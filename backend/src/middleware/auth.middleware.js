import { verifyAccessToken } from '../security/authentication/jwt.js';
import { User, Session, Role } from '../models/index.js';
import { getDefaultPermissionsForRole } from '../security/permissions/rbac.js';
import { AuthenticationError } from '../utils/errors.js';

export async function authenticate(req, res, next) {
  try {
    let token = req.cookies?.rprg_access;
    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.slice(7).trim();
    }
    if (!token) {
      return next(new AuthenticationError('Authentication required.', 'UNAUTHENTICATED'));
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      return next(new AuthenticationError('Session token is invalid or expired.', 'TOKEN_EXPIRED'));
    }

    const [user, session] = await Promise.all([
      User.findById(decoded.sub).select('-passwordHash').lean(),
      Session.findOne({
        _id: decoded.sid,
        userId: decoded.sub,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      }).lean(),
    ]);

    if (!user || !user.isActive || !user.isActivated) {
      return next(new AuthenticationError('Account is inactive or unavailable.', 'ACCOUNT_DISABLED'));
    }

    if (!session) {
      return next(new AuthenticationError('Session has been revoked or expired.', 'SESSION_REVOKED'));
    }

    const roleDoc = await Role.findOne({ name: user.role }).lean();
    const permissions = roleDoc?.permissions?.length
      ? roleDoc.permissions
      : getDefaultPermissionsForRole(user.role);

    req.user = {
      id: String(user._id),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      dataScope: user.dataScope || 'FIRM_WIDE',
      permissions,
      sessionId: String(session._id),
      mfaVerifiedAt: session.mfaVerifiedAt,
      lastStepUpAt: session.lastStepUpAt,
      mustChangePassword: Boolean(user.mustChangePassword),
    };

    next();
  } catch (err) {
    next(err);
  }
}
