/**
 * Restricts route access to users possessing one of the allowed roles.
 */
export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required.',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: `Forbidden: role '${req.user.role}' is not authorized to access this resource.`,
      });
    }

    return next();
  };
}

/**
 * Ensures hospital staff can only access their own assigned hospital record.
 */
export function enforceOwnHospital(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required.' });
  }

  if (req.user.role === 'hospital') {
    const userHospitalId = req.user.hospitalId?._id?.toString() || req.user.hospitalId?.toString();
    if (!userHospitalId || req.params.id !== userHospitalId) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: hospital staff can only access their assigned hospital.',
      });
    }
  }

  return next();
}
