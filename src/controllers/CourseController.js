const { Sequelize, Op } = require('sequelize');
const sequelize = require('../config/database');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const Note = require('../models/Note');
const Notification = require('../models/Notification');

// GET /api/courses
// Returns all courses; for the logged-in user it also flags which
// courses they are currently registered for ("enrolled") and how
// many students are registered for each course.
const getCourses = async (req, res) => {
    try {
        const userId = req.session.userId;

        const courses = await Course.findAll({ order: [['name', 'ASC']] });

        // Registered-student count per course (single grouped query)
        const counts = await Enrollment.findAll({
            attributes: ['courseId', [Sequelize.fn('COUNT', Sequelize.col('id')), 'count']],
            group: ['courseId']
        });
        const countMap = {};
        counts.forEach(row => {
            countMap[row.get('courseId')] = parseInt(row.get('count'), 10);
        });

        // Linked-note count per course (for the admin course manager)
        const noteCounts = await Note.findAll({
            attributes: ['courseId', [Sequelize.fn('COUNT', Sequelize.col('id')), 'count']],
            where: { courseId: { [Op.not]: null } },
            group: ['courseId']
        });
        const noteCountMap = {};
        noteCounts.forEach(row => {
            noteCountMap[row.get('courseId')] = parseInt(row.get('count'), 10);
        });

        // Courses the current user is registered for
        let myCourseIds = [];
        if (userId) {
            const mine = await Enrollment.findAll({
                where: { userId },
                attributes: ['courseId']
            });
            myCourseIds = mine.map(m => m.courseId);
        }

        res.json({
            success: true,
            courses: courses.map(c => ({
                id: c.id,
                code: c.code,
                name: c.name,
                description: c.description,
                enrolledCount: countMap[c.id] || 0,
                noteCount: noteCountMap[c.id] || 0,
                enrolled: myCourseIds.includes(c.id)
            }))
        });
    } catch (err) {
        console.error('Get Courses Error:', err);
        res.status(500).json({ success: false, message: 'Error fetching courses', error: err.message });
    }
};

// POST /api/courses/:id/register
// Register (enroll) the logged-in student for one course.
// A student can be registered for multiple courses at once.
const registerCourse = async (req, res) => {
    try {
        const courseId = parseInt(req.params.id, 10);
        if (!courseId) {
            return res.status(400).json({ success: false, message: 'Invalid course id' });
        }

        const course = await Course.findByPk(courseId);
        if (!course) {
            return res.status(404).json({ success: false, message: 'Course not found' });
        }

        const [enrollment, created] = await Enrollment.findOrCreate({
            where: { userId: req.session.userId, courseId }
        });

        if (!created) {
            return res.json({
                success: true,
                message: `You are already registered for ${course.name}.`,
                alreadyRegistered: true
            });
        }

        res.json({
            success: true,
            message: `Registered for ${course.name}. You will now be notified when new notes are uploaded for this course.`,
            course: { id: course.id, code: course.code, name: course.name }
        });
    } catch (err) {
        console.error('Register Course Error:', err);
        res.status(500).json({ success: false, message: 'Error registering for course', error: err.message });
    }
};

// POST /api/courses/:id/unregister
// Remove the logged-in student's registration for one course.
const unregisterCourse = async (req, res) => {
    try {
        const courseId = parseInt(req.params.id, 10);
        if (!courseId) {
            return res.status(400).json({ success: false, message: 'Invalid course id' });
        }

        const course = await Course.findByPk(courseId);
        if (!course) {
            return res.status(404).json({ success: false, message: 'Course not found' });
        }

        const deleted = await Enrollment.destroy({
            where: { userId: req.session.userId, courseId }
        });

        res.json({
            success: true,
            message: deleted
                ? `Unregistered from ${course.name}. You will no longer receive notifications for this course.`
                : `You were not registered for ${course.name}.`
        });
    } catch (err) {
        console.error('Unregister Course Error:', err);
        res.status(500).json({ success: false, message: 'Error unregistering from course', error: err.message });
    }
};

// POST /api/courses  (admin)
// Create a new course that students can register for.
const createCourse = async (req, res) => {
    try {
        const { code, name, description } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ success: false, message: 'Course name is required' });
        }

        const cleanName = name.trim();
        const cleanCode = code && code.trim() ? code.trim().toUpperCase() : null;

        // Uniqueness checks (name is unique, code is unique when provided)
        const dupClause = cleanCode
            ? { [Op.or]: [{ name: cleanName }, { code: cleanCode }] }
            : { name: cleanName };
        const duplicate = await Course.findOne({ where: dupClause });
        if (duplicate) {
            return res.status(409).json({
                success: false,
                message: duplicate.name === cleanName
                    ? `Course "${cleanName}" already exists`
                    : `Course code "${cleanCode}" is already used`
            });
        }

        const course = await Course.create({
            code: cleanCode,
            name: cleanName,
            description: description && description.trim() ? description.trim() : null
        });

        res.json({ success: true, message: `Course "${course.name}" created`, course });
    } catch (err) {
        console.error('Create Course Error:', err);
        res.status(500).json({ success: false, message: 'Error creating course', error: err.message });
    }
};

// DELETE /api/courses/:id  (admin)
// Remove a course entirely. Impact handled atomically in a transaction:
//   1. Every registration for this course is deleted — those students
//      stop receiving notifications for it immediately.
//   2. Notes that belonged to the course are KEPT (files and metadata
//      stay intact) but unlinked (courseId -> NULL).
//   3. Students who were registered are told (persisted notification +
//      real-time push) why their notifications stopped.
const deleteCourse = async (req, res) => {
    try {
        const courseId = parseInt(req.params.id, 10);
        if (!courseId) {
            return res.status(400).json({ success: false, message: 'Invalid course id' });
        }

        const course = await Course.findByPk(courseId);
        if (!course) {
            return res.status(404).json({ success: false, message: 'Course not found' });
        }

        // Students affected — captured before the enrollment rows vanish
        const enrolled = await Enrollment.findAll({
            where: { courseId },
            attributes: ['userId']
        });
        const affectedUserIds = enrolled.map(e => e.userId);
        const linkedNotes = await Note.count({ where: { courseId } });

        await sequelize.transaction(async (t) => {
            // 1) Remove all registrations for this course
            await Enrollment.destroy({ where: { courseId }, transaction: t });

            // 2) Keep notes but unlink them from the deleted course
            await Note.update(
                { courseId: null },
                { where: { courseId }, transaction: t }
            );

            // 3) Delete the course itself
            await course.destroy({ transaction: t });
        });

        // 4) Tell formerly-registered students (persisted so students who
        //    are offline see it on next login, plus real-time push)
        if (affectedUserIds.length > 0) {
            const codeLabel = course.code ? ` (${course.code})` : '';
            await Notification.bulkCreate(affectedUserIds.map(uid => ({
                userId: uid,
                noteId: null,
                courseId: null, // course no longer exists
                title: `Course removed: ${course.name}`,
                message: `The course "${course.name}"${codeLabel} was removed by an admin. Your registration was cancelled and you will no longer receive notifications for it. Notes already uploaded remain available.`
            })));

            affectedUserIds.forEach(uid => {
                if (req.io) {
                    req.io.to(`user_${uid}`).emit('course-deleted', {
                        courseId,
                        courseName: course.name,
                        createdAt: new Date().toISOString()
                    });
                }
            });
        }

        console.log(`Course deleted: "${course.name}" (id=${courseId}) — ` +
            `${affectedUserIds.length} registration(s) removed, ${linkedNotes} note(s) unlinked`);

        res.json({
            success: true,
            message: `Course "${course.name}" deleted — ` +
                `${affectedUserIds.length} registration(s) removed, ${linkedNotes} note(s) kept but unlinked`,
            removedEnrollments: affectedUserIds.length,
            unlinkedNotes: linkedNotes
        });
    } catch (err) {
        console.error('Delete Course Error:', err);
        res.status(500).json({ success: false, message: 'Error deleting course', error: err.message });
    }
};

module.exports = { getCourses, registerCourse, unregisterCourse, createCourse, deleteCourse };
