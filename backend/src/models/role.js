// File: src/models/role.js
const mongoose = require('mongoose');

const roleSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true }, 
  description: { type: String }
});

module.exports = mongoose.model('Role', roleSchema);