const mongoose = require('mongoose');

const submissionSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  submittedAt: {
    type: Date,
    default: Date.now
  },
  content: {
    type: String,
    required: [true, 'Submission content is required']
  },
  attachments: [{
    filename: String,
    url: String,
    size: Number,
    mimeType: String
  }],
  score: {
    type: Number,
    min: [0, 'Score cannot be negative'],
    max: [100, 'Score cannot exceed 100'],
    default: null
  },
  feedback: {
    type: String,
    maxLength: [1000, 'Feedback cannot exceed 1000 characters']
  },
  gradedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  gradedAt: {
    type: Date,
    default: null
  },
  isLate: {
    type: Boolean,
    default: false
  },
  attempts: {
    type: Number,
    default: 1,
    min: 1
  }
}, {
  timestamps: true
});

const assignmentSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Assignment title is required'],
    trim: true,
    maxLength: [200, 'Assignment title cannot exceed 200 characters']
  },
  description: {
    type: String,
    required: [true, 'Assignment description is required'],
    maxLength: [2000, 'Assignment description cannot exceed 2000 characters']
  },
  instructions: {
    type: String,
    required: [true, 'Assignment instructions are required'],
    maxLength: [3000, 'Assignment instructions cannot exceed 3000 characters']
  },
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: [true, 'Course is required']
  },
  instructor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Instructor is required']
  },
  type: {
    type: String,
    enum: {
      values: ['homework', 'quiz', 'project', 'exam', 'presentation', 'lab', 'essay'],
      message: 'Assignment type must be a valid option'
    },
    required: [true, 'Assignment type is required']
  },
  totalPoints: {
    type: Number,
    required: [true, 'Total points is required'],
    min: [1, 'Total points must be at least 1'],
    max: [1000, 'Total points cannot exceed 1000']
  },
  dueDate: {
    type: Date,
    required: [true, 'Due date is required']
  },
  availableFrom: {
    type: Date,
    default: Date.now
  },
  availableUntil: {
    type: Date,
    default: null
  },
  allowLateSubmissions: {
    type: Boolean,
    default: true
  },
  latePenalty: {
    type: Number,
    default: 10,
    min: [0, 'Late penalty cannot be negative'],
    max: [100, 'Late penalty cannot exceed 100%']
  },
  maxAttempts: {
    type: Number,
    default: 1,
    min: [1, 'Maximum attempts must be at least 1']
  },
  timeLimit: {
    type: Number, // in minutes
    default: null,
    min: [1, 'Time limit must be at least 1 minute']
  },
  isPublished: {
    type: Boolean,
    default: false
  },
  rubric: [{
    criteria: {
      type: String,
      required: true,
      maxLength: [200, 'Rubric criteria cannot exceed 200 characters']
    },
    description: {
      type: String,
      maxLength: [500, 'Rubric description cannot exceed 500 characters']
    },
    points: {
      type: Number,
      required: true,
      min: [0, 'Rubric points cannot be negative']
    }
  }],
  resources: [{
    title: {
      type: String,
      required: true,
      maxLength: [100, 'Resource title cannot exceed 100 characters']
    },
    type: {
      type: String,
      enum: ['link', 'file', 'video', 'document'],
      required: true
    },
    url: String,
    description: {
      type: String,
      maxLength: [300, 'Resource description cannot exceed 300 characters']
    }
  }],
  submissions: [submissionSchema],
  statistics: {
    totalSubmissions: {
      type: Number,
      default: 0
    },
    averageScore: {
      type: Number,
      default: 0
    },
    highestScore: {
      type: Number,
      default: 0
    },
    lowestScore: {
      type: Number,
      default: 0
    },
    onTimeSubmissions: {
      type: Number,
      default: 0
    },
    lateSubmissions: {
      type: Number,
      default: 0
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for assignment status
assignmentSchema.virtual('status').get(function() {
  const now = new Date();
  if (now < this.availableFrom) return 'upcoming';
  if (this.availableUntil && now > this.availableUntil) return 'closed';
  if (now > this.dueDate) return 'overdue';
  return 'active';
});

// Indexes for better query performance
assignmentSchema.index({ course: 1 });
assignmentSchema.index({ instructor: 1 });
assignmentSchema.index({ dueDate: 1 });
assignmentSchema.index({ isPublished: 1 });
assignmentSchema.index({ type: 1 });

// Pre-save middleware
assignmentSchema.pre('save', function(next) {
  // Validate dates
  if (this.dueDate <= this.availableFrom) {
    return next(new Error('Due date must be after available from date'));
  }
  if (this.availableUntil && this.availableUntil <= this.dueDate) {
    return next(new Error('Available until date must be after due date'));
  }
  next();
});

// Instance method to check if assignment is available
assignmentSchema.methods.isAvailable = function() {
  const now = new Date();
  return this.isPublished && 
         now >= this.availableFrom && 
         (!this.availableUntil || now <= this.availableUntil);
};

// Instance method to check if assignment accepts submissions
assignmentSchema.methods.acceptsSubmissions = function() {
  const now = new Date();
  return this.isAvailable() && 
         (this.allowLateSubmissions || now <= this.dueDate);
};

// Instance method to get student submission
assignmentSchema.methods.getStudentSubmission = function(studentId) {
  return this.submissions.find(sub => sub.student.toString() === studentId.toString());
};

// Instance method to calculate statistics
assignmentSchema.methods.calculateStatistics = async function() {
  const gradedSubmissions = this.submissions.filter(sub => sub.score !== null);
  
  if (gradedSubmissions.length === 0) {
    this.statistics = {
      totalSubmissions: this.submissions.length,
      averageScore: 0,
      highestScore: 0,
      lowestScore: 0,
      onTimeSubmissions: this.submissions.filter(sub => !sub.isLate).length,
      lateSubmissions: this.submissions.filter(sub => sub.isLate).length
    };
  } else {
    const scores = gradedSubmissions.map(sub => sub.score);
    this.statistics = {
      totalSubmissions: this.submissions.length,
      averageScore: scores.reduce((a, b) => a + b, 0) / scores.length,
      highestScore: Math.max(...scores),
      lowestScore: Math.min(...scores),
      onTimeSubmissions: this.submissions.filter(sub => !sub.isLate).length,
      lateSubmissions: this.submissions.filter(sub => sub.isLate).length
    };
  }
  
  return await this.save();
};

// Static method to find by course
assignmentSchema.statics.findByCourse = function(courseId) {
  return this.find({ course: courseId, isPublished: true });
};

// Static method to find upcoming assignments
assignmentSchema.statics.findUpcoming = function(courseId) {
  const now = new Date();
  return this.find({ 
    course: courseId,
    isPublished: true,
    dueDate: { $gte: now }
  }).sort({ dueDate: 1 });
};

module.exports = mongoose.model('Assignment', assignmentSchema);