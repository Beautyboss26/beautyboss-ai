const c = require('../lib/core');
module.exports = async function handler(req,res) {
  c.secure(res);
  return res.status(503).json({error:'Payments are disabled in native staging.'});
};
