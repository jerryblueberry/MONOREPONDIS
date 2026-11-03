const asyncHandler = require('express-async-handler');
const WorkerProfile = require('../models/worker-profile-model');
const { deleteResource } = require('../utils/cloudinary');

exports.removeOtherCertification = asyncHandler(async (req, res) => {
    const userId = req.user._id;
  const { otherCertificationId } = req.params;

  // 1. Find the worker profile
  const workerProfile = await WorkerProfile.findOne({ user: userId });
  if (!workerProfile) {
    return res.status(404).json({ message: 'Worker profile not found' });
  }

  // 2. Find the index of the certification to remove
  const certIndex = workerProfile.otherCertifications.findIndex(
    cert => cert._id.toString() === otherCertificationId
  );
  if (certIndex === -1) {
    return res.status(404).json({ message: 'Other certification not found' });
  }

  // 3. Get the certification and its document publicIds
  const otherCertification = workerProfile.otherCertifications[certIndex];
  const publicIds = otherCertification.documents.map(doc => doc.publicId);

  // 4. Remove the certification from the array
  workerProfile.otherCertifications.splice(certIndex, 1);
  await workerProfile.save();

  // 5. Delete all documents from Cloudinary (in parallel)
  await Promise.all(
    publicIds.map(publicId => deleteResource(publicId))
  );

  res.status(200).json({ message: 'Other certification and its documents removed successfully' });
});