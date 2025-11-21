import { useKeycloak } from '@/providers/KeycloakProvider';

interface PermissionCheck {
  role?: string;
  deviceTrust?: number;
  opaObligation?: any;
}

export const usePermission = () => {
  const { authenticated, roles, user } = useKeycloak();

  const hasRole = (requiredRole: string): boolean => {
    return roles.includes(requiredRole);
  };

  const hasAnyRole = (requiredRoles: string[]): boolean => {
    return requiredRoles.some(role => roles.includes(role));
  };

  const hasAllRoles = (requiredRoles: string[]): boolean => {
    return requiredRoles.every(role => roles.includes(role));
  };

  const checkDeviceTrust = (minTrust: number): boolean => {
    // TODO: Implement device trust check
    // For now, assume trust level from user metadata
    const deviceTrust = user?.deviceTrust || 0;
    return deviceTrust >= minTrust;
  };

  const checkPermission = (checks: PermissionCheck): boolean => {
    if (!authenticated) return false;

    if (checks.role && !hasRole(checks.role)) return false;

    if (checks.deviceTrust !== undefined && !checkDeviceTrust(checks.deviceTrust)) return false;

    // TODO: Implement OPA obligation check
    if (checks.opaObligation) {
      // Placeholder for OPA integration
      return true;
    }

    return true;
  };

  return {
    hasRole,
    hasAnyRole,
    hasAllRoles,
    checkDeviceTrust,
    checkPermission,
    authenticated,
    roles,
    user,
  };
};