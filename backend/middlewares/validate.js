const AppError = require('../utils/appError');

// Generic Joi validator middleware
module.exports = (schema, property = 'body') => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property], { abortEarly: false, stripUnknown: true });
    if (error) {
      const message = error.details.map(d => d.message.replace(/"/g, '')).join(', ');
      return next(new AppError(message, 400));
    }
    req[property] = value;
    next();
  };
};


