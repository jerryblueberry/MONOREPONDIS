const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  job: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Job',
    required: true
  },
  reviewer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  reviewedUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  reviewerType: {
    type: String,
    enum: ['worker', 'employer'],
    required: true
  },
  rating: {
    type: Number,
    min: 1,
    max: 5,
    required: true
  },
  comment: {
    type: String,
    required: true,
    trim: true,
    maxlength: [500, 'A review cannot be more than 500 characters']
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Compound index to ensure uniqueness (one review per job per reviewer)
reviewSchema.index({ job: 1, reviewer: 1 }, { unique: true });

// Static method to calculate average rating for a user
reviewSchema.statics.calcAverageRatings = async function(userId) {
  const stats = await this.aggregate([
    {
      $match: { reviewedUser: userId }
    },
    {
      $group: {
        _id: '$reviewedUser',
        nRating: { $sum: 1 },
        avgRating: { $avg: '$rating' }
      }
    }
  ]);

  if (stats.length > 0) {
    await mongoose.model('WorkerProfile').findOneAndUpdate(
      { user: userId },
      {
        $set: {
          'ratings.average': Math.round(stats[0].avgRating * 10) / 10,
          'ratings.count': stats[0].nRating
        }
      }
    );
  } else {
    await mongoose.model('WorkerProfile').findOneAndUpdate(
      { user: userId },
      {
        $set: {
          'ratings.average': 0,
          'ratings.count': 0
        }
      }
    );
  }
};

// Call calcAverageRatings after save
reviewSchema.post('save', function() {
  this.constructor.calcAverageRatings(this.reviewedUser);
});

// Call calcAverageRatings before removing a review
reviewSchema.pre(/^findOneAnd/, async function(next) {
  this.r = await this.findOne();
  next();
});

reviewSchema.post(/^findOneAnd/, async function() {
  await this.r.constructor.calcAverageRatings(this.r.reviewedUser);
});

module.exports = mongoose.model('Review', reviewSchema);