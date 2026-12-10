const Joi = require('joi');

const authSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().max(255).required(),
  password: Joi.string().min(8).max(128).required()
});

const tokenSchema = Joi.object({
  token: Joi.string().pattern(/^\d{6}$/).required()
});

function validateAuth(payload) {
  return authSchema.validate(payload, { abortEarly: false, stripUnknown: true });
}

function validateToken(payload) {
  return tokenSchema.validate(payload, { stripUnknown: true });
}

module.exports = { validateAuth, validateToken };