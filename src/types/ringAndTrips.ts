export type TripServiceType = 'standard' | 'ev' | 'wheelchair_nemt' | 'delivery';

export type RingVerificationStatus =
  | 'verified_curb'
  | 'package_handoff_verified'
  | 'not_linked';

export interface TripHistoryItem {
  id: string;
  dateIso: string;
  formattedDate: string;
  driverName: string;
  driverState?: string;
  driverZipLast3?: string;
  driverZoneCode?: string;
  driverZoneColor?: string;
  driverZoneColorHex?: string;
  vehicleModel: string;
  vehiclePlate: string;
  pickup: string;
  destination: string;
  distanceMiles: number;
  durationMins: number;
  fare: string;
  serviceType: TripServiceType;
  ficoDriveScore: number;
  ficoTier: 'Exceptional' | 'Very Good' | 'Good' | 'Fair';
  brakingScore: number;
  accelerationScore: number;
  handsFreeScore: number;
  bacVerified: boolean;
  ringVerificationStatus: RingVerificationStatus;
  communityDiscountGroup?: string;
  communityDiscountLabel?: string;
  communityDiscountAmount?: number;
  oneStopDonationCredit?: number;
}

export type RingChannel =
  | 'ride'
  | 'search'
  | 'delivery'
  | 'appointment'
  | 'safety_zone';

export type RingEventStage =
  | 'en_route'
  | 'arrived'
  | 'package_verified'
  | 'package_pickup_alert'
  | 'visitor_identified'
  | 'perimeter_registry_alert';

export interface RingNetworkEvent {
  id: string;
  timestampIso: string;
  channel: RingChannel;
  stage: RingEventStage;
  visitorLabel: string;
  locationLabel: string;
  hmacVerified: boolean;
  hmacEncoding: 'hex' | 'base64url';
  digestPreview: string;
  summary: string;
}

export type PackageCustodyStatus =
  | 'en_route'
  | 'delivered_ring_verified'
  | 'pickup_detected'
  | 'received_proper_person'
  | 'claim_verified_theft'
  | 'claim_verified_wrong_address';

export interface DoubleCheckAuditStep {
  label: string;
  status: 'passed' | 'flagged';
  detail: string;
}

export interface PackageClaimAudit {
  claimId: string;
  reason: 'porch_theft' | 'wrong_address' | 'unauthorized_pickup';
  initiatedAtIso: string;
  verdict: string;
  doubleCheckSteps: DoubleCheckAuditStep[];
  signedReceiptDigest: string;
}

export interface RingPackageCustody {
  packageId: string;
  merchant: string;
  courierLabel: string;
  expectedAddress: string;
  dropOffGpsOffsetMeters: number;
  deliveredAtIso: string;
  pickupDetectedAtIso?: string;
  status: PackageCustodyStatus;
  verifiedVia: 'stearsafe_app' | 'ring_app' | 'delegate_pin' | 'none';
  authorizedDelegateLabel: string;
  delegatePinHint: string;
  ringHmacVerified: boolean;
  claimAudit?: PackageClaimAudit;
}

export type BusinessCategory =
  | 'daycare'
  | 'school'
  | 'park'
  | 'retail'
  | 'medical'
  | 'property_mgmt'
  | 'delivery_hub';

export interface RingBusinessProfile {
  id: string;
  businessName: string;
  category: BusinessCategory;
  locationCount: number;
  alertRoutingMode: 'unified' | 'role_based';
  enabledChannels: RingChannel[];
  visitorIdEnabled: boolean;
  packageCustodyClaimsEnabled: boolean;
  safetyZoneRegistryAddonEnabled: boolean;
  enrolledAtIso: string;
}

export interface RingStatusResponse {
  zeroLocalStorePolicy: true;
  supportEmail: string;
  supportPhone: string;
  appId: string;
  ringConsoleUrls: {
    homepage: string;
    privacyPolicy: string;
    termsOfService: string;
    accountLinkStaging: string;
    accountLinkProduction: string;
    tokenExchangeStaging: string;
    tokenExchangeProduction: string;
    webhookStaging: string;
    webhookProduction: string;
  };
  credentialsConfigured: {
    clientId: boolean;
    clientSecret: boolean;
    hmacSigningKey: boolean;
    publicRegistryApiKey: boolean;
  };
  linkedAccountCount: number;
  recentEvents: RingNetworkEvent[];
  packages: RingPackageCustody[];
  businesses: RingBusinessProfile[];
}
