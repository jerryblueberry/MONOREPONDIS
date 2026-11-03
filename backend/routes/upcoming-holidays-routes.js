const express = require('express');
const router = express.Router();
const { createUpcomingHoliday, getUpcomingHolidaysForUser, deleteUpcomingHoliday, updateUpcomingHoliday } = require('../controllers/upcoming-holidays-admin-controller');
const authMiddleware = require('../middlewares/authMiddleware');

// Protect all routes below
router.use(authMiddleware.protect);


// Create a new upcoming holiday (admin only)
router.post('/create', createUpcomingHoliday);  
            
// Get the upcoming holidays for the user
router.get('/my', getUpcomingHolidaysForUser);
router.delete('/delete/:id', deleteUpcomingHoliday);    
router.put('/update/:id', updateUpcomingHoliday);
// Export the router for use in main app
module.exports = router;