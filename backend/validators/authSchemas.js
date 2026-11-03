const Joi = require('joi');
const { parsePhoneNumberFromString } = require('libphonenumber-js');
const roles = require('../constants/roles');

const phoneForCountry = (value, country) => {
  const parsed = parsePhoneNumberFromString(String(value || '').trim(), country || undefined);
  if (!country || !parsed || !parsed.isValid()) return null;
  if (parsed.country && parsed.country !== country) return null;
  return parsed.number;
};

const phoneCountry = Joi.string().trim().uppercase().length(2).required().messages({
  'any.required': 'Select a country for the phone number',
  'string.empty': 'Select a country for the phone number',
  'string.length': 'Select a country for the phone number',
});

const phone = Joi.string().trim().max(20).required().custom((value, helpers) => {
  const country = helpers.state.ancestors[0]?.phoneCountry;
  const number = phoneForCountry(value, country);
  if (!number) return helpers.error('any.invalid');
  return number;
}).messages({
  'any.invalid': 'Enter a valid phone number for the selected country.',
  'any.required': 'Phone number is required',
  'string.empty': 'Phone number is required',
  'string.max': 'Enter a valid phone number for the selected country.',
});

const email = Joi.string().email().max(254).required();
const password = Joi.string()
  .min(8)
  .max(128)
  .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).+$/)
  .required();

exports.signup = Joi.object({
  email,
  password,
  firstName: Joi.string().trim().min(1).max(50).required(),
  lastName: Joi.string().trim().min(1).max(50).required(),
  phone,
  phoneCountry,
  termsAndConditionsAccepted: Joi.boolean().valid(true).required(),
  // Allow only known roles (server will enforce/override where needed)
  role: Joi.string().valid(roles.WORKER, roles.EMPLOYER, roles.ADMIN, roles.CLIENT).optional()
});

exports.clientSignup = exports.signup.keys({
  role: Joi.string().valid(roles.CLIENT).optional()
});

exports.login = Joi.object({
  email,
  password,
  portal: Joi.string().valid('worker', 'client', 'admin').optional(),
  rememberMe: Joi.boolean().optional()
});

exports.google = Joi.object({
  access_token: Joi.string().min(10).required(),
  termsAndConditionsAccepted: Joi.boolean().optional(),
  portal: Joi.string().valid('worker', 'client', 'admin').optional()
});

exports.googleClient = exports.google.keys({
  role: Joi.string().valid(roles.CLIENT).optional(),
  portal: Joi.string().valid('client').optional()
});


