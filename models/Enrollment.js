const mongoose = require('mongoose');

const enrollmentSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Student is required']
  },
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: [true, 'Course is required']
  },
  enrollmentDate: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: {
      values: ['active', 'completed', 'dropped', 'suspended'],
      message: 'Status must be active, completed, dropped, or suspended'
    },
    default: 'active'
  },
  progress: {
    type: Number,
    default: 0,
    min: [0, 'Progress cannot be negative'],
    max: [100, 'Progress cannot exceed 100%']
  },
  completionDate: {
    type: Date,
    default: null
  },
  grade: {
    type: String,
    enum: ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F', null],
    default: null
  },
  finalScore: {
    type: Number,
    min: [0, 'Final score cannot be negative'],
    max: [100, 'Final score cannot exceed 100'],
    default: null
  },
  attendance: {
    type: Number,
    default: 0,
    min: [0, 'Attendance cannot be negative'],
    max: [100, 'Attendance cannot exceed 100%']
  },
  paymentStatus: {
    type: String,
    enum: {
      values: ['pending', 'paid', 'failed', 'refunded'],
      message: 'Payment status must be pending, paid, failed, or refunded'
    },
    default: 'pending'
  },
  paymentDate: {
    type: Date,
    default: null
  },
  notes: {
    type: String,
    maxLength: [500, 'Notes cannot exceed 500 characters']
  },
  certificateIssued: {
    type: Boolean,
    default: false
  },
  certificateIssuedDate: {
    type: Date,
    default: null
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Compound index to ensure unique enrollment per student per course
enrollmentSchema.index({ student: 1, course: 1 }, { unique: true });

// Other indexes for better query performance
enrollmentSchema.index({ student: 1 });
enrollmentSchema.index({ course: 1 });
enrollmentSchema.index({ status: 1 });
enrollmentSchema.index({ enrollmentDate: -1 });

// Virtual for enrollment duration
enrollmentSchema.virtual('enrollmentDuration').get(function() {
  const endDate = this.completionDate || new Date();
  const startDate = this.enrollmentDate;
  const diffTime = Math.abs(endDate - startDate);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays;
});

// Pre-save middleware
enrollmentSchema.pre('save', function(next) {
  // Set completion date when status changes to completed
  if (this.isModified('status') && this.status === 'completed' && !this.completionDate) {
    this.completionDate = new Date();
    this.progress = 100;
  }

  // Set certificate issued date when certificate is issued
  if (this.isModified('certificateIssued') && this.certificateIssued && !this.certificateIssuedDate) {
    this.certificateIssuedDate = new Date();
  }

  // Calculate grade based on final score
  if (this.isModified('finalScore') && this.finalScore !== null) {
    this.grade = this.calculateGrade(this.finalScore);
  }

  next();
});

// Instance method to calculate grade
enrollmentSchema.methods.calculateGrade = function(score) {
  if (score >= 97) return 'A+';
  if (score >= 93) return 'A';
  if (score >= 90) return 'A-';
  if (score >= 87) return 'B+';
  if (score >= 83) return 'B';
  if (score >= 80) return 'B-';
  if (score >= 77) return 'C+';
  if (score >= 73) return 'C';
  if (score >= 70) return 'C-';
  if (score >= 60) return 'D';
  return 'F';
};

// Instance method to update progress
enrollmentSchema.methods.updateProgress = async function(newProgress) {
  this.progress = Math.min(100, Math.max(0, newProgress));
  if (this.progress === 100 && this.status === 'active') {
    this.status = 'completed';
  }
  return await this.save();
};

// Static method to find active enrollments
enrollmentSchema.statics.findActive = function() {
  return this.find({ status: 'active' });
};

// Static method to find by student
enrollmentSchema.statics.findByStudent = function(studentId) {
  return this.find({ student: studentId }).populate('course');
};

// Static method to find by course
enrollmentSchema.statics.findByCourse = function(courseId) {
  return this.find({ course: courseId }).populate('student');
};

module.exports = mongoose.model('Enrollment', enrollmentSchema);