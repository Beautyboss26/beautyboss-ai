const c = require('../lib/core');
module.exports = async function handler(req,res) {
  c.secure(res);
  if (req.method === 'GET') return res.status(200).json({enabled:false,ready:false,billingEnabled:false});
  return res.status(503).json({error:'Payments are disabled in native staging.'});
};
