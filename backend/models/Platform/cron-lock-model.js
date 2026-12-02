const mongoose = require('mongoose');

const cronLockSchema = new mongoose.Schema(
  {
    lockName: { type: String, required: true, unique: true },
    owner: { type: String, required: true },
    lockedUntil: { type: Date, required: true, index: true },
  },
  { timestamps: true },
);

/**
 * Acquire a lock for `ttlMs`. Returns true if acquired.
 */
cronLockSchema.statics.acquire = async function acquire(lockName, owner, ttlMs = 300000) {
  const now = new Date();
  const lockedUntil = new Date(now.getTime() + ttlMs);
  try {
    const updated = await this.findOneAndUpdate(
      {
        lockName,
        $or: [{ lockedUntil: { $lte: now } }, { lockedUntil: { $exists: false } }],
      },
      { $set: { owner, lockedUntil } },
      { upsert: true, new: true },
    );
    return Boolean(updated && updated.owner === owner && updated.lockedUntil > now);
  } catch (err) {
    // Race on unique upsert
    if (err?.code === 11000) {
      const again = await this.findOneAndUpdate(
        { lockName, lockedUntil: { $lte: now } },
        { $set: { owner, lockedUntil } },
        { new: true },
      );
      return Boolean(again && again.owner === owner);
    }
    throw err;
  }
};

cronLockSchema.statics.release = async function release(lockName, owner) {
  await this.deleteOne({ lockName, owner });
};

module.exports = mongoose.model('CronLock', cronLockSchema);
