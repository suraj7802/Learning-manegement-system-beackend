const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Course title is required'],
    trim: true,
    maxLength: [100, 'Course title cannot exceed 100 characters']
  },
  description: {
    type: String,
    required: [true, 'Course description is required'],
    maxLength: [1000, 'Course description cannot exceed 1000 characters']
  },
  shortDescription: {
    type: String,
    required: [true, 'Short description is required'],
    maxLength: [200, 'Short description cannot exceed 200 characters']
  },
  instructor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Course instructor is required']
  },
  category: {
    type: String,
    required: [true, 'Course category is required'],
    enum: {
      values: ['Programming', 'Design', 'Marketing', 'Business', 'Photography', 'Music', 'Other'],
      message: 'Category must be a valid option'
    }
  },
  level: {
    type: String,
    required: [true, 'Course level is required'],
    enum: {
      values: ['Beginner', 'Intermediate', 'Advanced'],
      message: 'Level must be Beginner, Intermediate, or Advanced'
    }
  },
  duration: {
    type: Number,
    required: [true, 'Course duration is required'],
    min: [1, 'Duration must be at least 1 hour']
  },
  price: {
    type: Number,
    required: [true, 'Course price is required'],
    min: [0, 'Price cannot be negative'],
    default: 0
  },
  thumbnail: {
    type: String,
    default: null
  },
  syllabus: [{
    week: {
      type: Number,
      required: true
    },
    title: {
      type: String,
      required: true,
      maxLength: [100, 'Week title cannot exceed 100 characters']
    },
    topics: [{
      type: String,
      maxLength: [200, 'Topic cannot exceed 200 characters']
    }]
  }],
  prerequisites: [{
    type: String,
    maxLength: [100, 'Prerequisite cannot exceed 100 characters']
  }],
  learningObjectives: [{
    type: String,
    required: true,
    maxLength: [200, 'Learning objective cannot exceed 200 characters']
  }],
  isPublished: {
    type: Boolean,
    default: false
  },
  maxEnrollments: {
    type: Number,
    default: null
  },
  currentEnrollments: {
    type: Number,
    default: 0
  },
  rating: {
    average: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    count: {
      type: Number,
      default: 0
    }
  },
  tags: [{
    type: String,
    maxLength: [50, 'Tag cannot exceed 50 characters']
  }],
  startDate: {
    type: Date,
    required: [true, 'Course start date is required']
  },
  endDate: {
    type: Date,
    required: [true, 'Course end date is required']
  },
  enrollmentDeadline: {
    type: Date,
    required: [true, 'Enrollment deadline is required']
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for enrollment status
courseSchema.virtual('enrollmentStatus').get(function() {
  if (this.maxEnrollments && this.currentEnrollments >= this.maxEnrollments) {
    return 'full';
  }
  if (new Date() > this.enrollmentDeadline) {
    return 'closed';
  }
  return 'open';
});

// Virtual for duration in weeks
courseSchema.virtual('durationWeeks').get(function() {
  return Math.ceil(this.duration / 7);
});

// Indexes for better query performance
courseSchema.index({ instructor: 1 });
courseSchema.index({ category: 1 });
courseSchema.index({ level: 1 });
courseSchema.index({ isPublished: 1 });
courseSchema.index({ 'rating.average': -1 });
courseSchema.index({ createdAt: -1 });

// Validate end date is after start date
courseSchema.pre('save', function(next) {
  if (this.endDate <= this.startDate) {
    return next(new Error('End date must be after start date'));
  }
  if (this.enrollmentDeadline > this.startDate) {
    return next(new Error('Enrollment deadline must be before or on start date'));
  }
  next();
});

// Static method to find published courses
courseSchema.statics.findPublished = function() {
  return this.find({ isPublished: true });
};

// Static method to find courses by category
courseSchema.statics.findByCategory = function(category) {
  return this.find({ category, isPublished: true });
};

// Static method to find courses by instructor
courseSchema.statics.findByInstructor = function(instructorId) {
  return this.find({ instructor: instructorId });
};

// Instance method to check if enrollment is available
courseSchema.methods.canEnroll = function() {
  return this.enrollmentStatus === 'open' && this.isPublished;
};

module.exports = mongoose.model('Course', courseSchema);