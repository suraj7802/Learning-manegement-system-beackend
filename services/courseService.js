const Course = require('../models/Course');
const User = require('../models/User');
const Enrollment = require('../models/Enrollment');

class CourseService {
  // Calculate course rating based on enrollments
  static async calculateCourseRating(courseId) {
    try {
      const enrollments = await Enrollment.find({
        course: courseId,
        finalScore: { $ne: null }
      });

      if (enrollments.length === 0) {
        return { average: 0, count: 0 };
      }

      // Convert final scores to ratings (0-5 scale)
      const ratings = enrollments.map(enrollment => {
        return Math.round((enrollment.finalScore / 100) * 5);
      });

      const average = ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
      
      return {
        average: Math.round(average * 10) / 10, // Round to 1 decimal place
        count: ratings.length
      };
    } catch (error) {
      console.error('Calculate course rating error:', error);
      throw error;
    }
  }

  // Update course rating
  static async updateCourseRating(courseId) {
    try {
      const rating = await this.calculateCourseRating(courseId);
      
      await Course.findByIdAndUpdate(courseId, {
        'rating.average': rating.average,
        'rating.count': rating.count
      });

      return rating;
    } catch (error) {
      console.error('Update course rating error:', error);
      throw error;
    }
  }

  // Get recommended courses for a student
  static async getRecommendedCourses(studentId, limit = 5) {
    try {
      // Get student's enrolled courses and their categories
      const enrollments = await Enrollment.find({ student: studentId })
        .populate('course', 'category level');

      const enrolledCategories = enrollments.map(e => e.course.category);
      const enrolledCourseIds = enrollments.map(e => e.course._id);

      // Find courses in similar categories that the student is not enrolled in
      const recommendedCourses = await Course.find({
        _id: { $nin: enrolledCourseIds },
        category: { $in: enrolledCategories },
        isPublished: true,
        enrollmentDeadline: { $gt: new Date() }
      })
      .populate('instructor', 'firstName lastName profileImage')
      .sort({ 'rating.average': -1, currentEnrollments: -1 })
      .limit(limit);

      return recommendedCourses;
    } catch (error) {
      console.error('Get recommended courses error:', error);
      throw error;
    }
  }

  // Get popular courses
  static async getPopularCourses(limit = 10) {
    try {
      const popularCourses = await Course.find({
        isPublished: true,
        enrollmentDeadline: { $gt: new Date() }
      })
      .populate('instructor', 'firstName lastName profileImage')
      .sort({ currentEnrollments: -1, 'rating.average': -1 })
      .limit(limit);

      return popularCourses;
    } catch (error) {
      console.error('Get popular courses error:', error);
      throw error;
    }
  }

  // Get course completion rate
  static async getCourseCompletionRate(courseId) {
    try {
      const totalEnrollments = await Enrollment.countDocuments({ course: courseId });
      const completedEnrollments = await Enrollment.countDocuments({
        course: courseId,
        status: 'completed'
      });

      if (totalEnrollments === 0) return 0;

      return Math.round((completedEnrollments / totalEnrollments) * 100);
    } catch (error) {
      console.error('Get course completion rate error:', error);
      throw error;
    }
  }

  // Validate course enrollment eligibility
  static async validateEnrollmentEligibility(studentId, courseId) {
    try {
      const course = await Course.findById(courseId);
      if (!course) {
        throw new Error('Course not found');
      }

      // Check if course is published
      if (!course.isPublished) {
        throw new Error('Course is not published');
      }

      // Check enrollment deadline
      if (new Date() > course.enrollmentDeadline) {
        throw new Error('Enrollment deadline has passed');
      }

      // Check maximum enrollments
      if (course.maxEnrollments && course.currentEnrollments >= course.maxEnrollments) {
        throw new Error('Course is full');
      }

      // Check if already enrolled
      const existingEnrollment = await Enrollment.findOne({
        student: studentId,
        course: courseId
      });

      if (existingEnrollment) {
        throw new Error('Already enrolled in this course');
      }

      return true;
    } catch (error) {
      console.error('Validate enrollment eligibility error:', error);
      throw error;
    }
  }

  // Get course statistics for instructor
  static async getInstructorCourseStats(instructorId) {
    try {
      const courses = await Course.find({ instructor: instructorId });
      const courseIds = courses.map(c => c._id);

      const totalEnrollments = await Enrollment.countDocuments({
        course: { $in: courseIds }
      });

      const completedEnrollments = await Enrollment.countDocuments({
        course: { $in: courseIds },
        status: 'completed'
      });

      const totalRevenue = courses.reduce((sum, course) => {
        return sum + (course.price * course.currentEnrollments);
      }, 0);

      const averageRating = courses.length > 0
        ? courses.reduce((sum, course) => sum + course.rating.average, 0) / courses.length
        : 0;

      return {
        totalCourses: courses.length,
        publishedCourses: courses.filter(c => c.isPublished).length,
        totalEnrollments,
        completedEnrollments,
        totalRevenue,
        averageRating: Math.round(averageRating * 10) / 10,
        completionRate: totalEnrollments > 0 ? Math.round((completedEnrollments / totalEnrollments) * 100) : 0
      };
    } catch (error) {
      console.error('Get instructor course stats error:', error);
      throw error;
    }
  }

  // Bulk update course ratings
  static async bulkUpdateRatings() {
    try {
      const courses = await Course.find({});
      
      for (const course of courses) {
        await this.updateCourseRating(course._id);
      }

      console.log(`Updated ratings for ${courses.length} courses`);
      return courses.length;
    } catch (error) {
      console.error('Bulk update ratings error:', error);
      throw error;
    }
  }

  // Search courses with advanced filters
  static async searchCourses(searchParams) {
    try {
      const {
        query,
        category,
        level,
        minPrice,
        maxPrice,
        minRating,
        instructorId,
        tags,
        sortBy = 'relevance',
        page = 1,
        limit = 12
      } = searchParams;

      let filter = { isPublished: true };

      // Text search
      if (query) {
        filter.$or = [
          { title: { $regex: query, $options: 'i' } },
          { description: { $regex: query, $options: 'i' } },
          { shortDescription: { $regex: query, $options: 'i' } },
          { tags: { $in: [new RegExp(query, 'i')] } }
        ];
      }

      // Category filter
      if (category) filter.category = category;

      // Level filter
      if (level) filter.level = level;

      // Price range filter
      if (minPrice !== undefined) filter.price = { ...filter.price, $gte: minPrice };
      if (maxPrice !== undefined) filter.price = { ...filter.price, $lte: maxPrice };

      // Rating filter
      if (minRating) filter['rating.average'] = { $gte: minRating };

      // Instructor filter
      if (instructorId) filter.instructor = instructorId;

      // Tags filter
      if (tags && tags.length > 0) filter.tags = { $in: tags };

      // Build sort object
      let sort = {};
      switch (sortBy) {
        case 'price_low':
          sort.price = 1;
          break;
        case 'price_high':
          sort.price = -1;
          break;
        case 'rating':
          sort['rating.average'] = -1;
          break;
        case 'newest':
          sort.createdAt = -1;
          break;
        case 'popular':
          sort.currentEnrollments = -1;
          break;
        default:
          sort.createdAt = -1;
      }

      const courses = await Course.find(filter)
        .populate('instructor', 'firstName lastName profileImage')
        .sort(sort)
        .limit(limit * 1)
        .skip((page - 1) * limit);

      const total = await Course.countDocuments(filter);

      return {
        courses,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / limit),
          totalCourses: total,
          hasNext: page < Math.ceil(total / limit),
          hasPrev: page > 1
        }
      };
    } catch (error) {
      console.error('Search courses error:', error);
      throw error;
    }
  }
}

module.exports = CourseService;