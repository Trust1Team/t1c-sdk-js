/**
 * OPTIONAL Belgian eID helpers for BOSA esign remote signing (Trust1Connector 4.0.0+).
 *
 * eID 1.8 cards no longer hold a usable on-card non-repudiation key for qualified
 * signatures; on Windows and macOS 14.6+ the connector signs through the BOSA esign
 * application (esign.belgium.be) instead. The connector does this automatically in the
 * existing `sign()` / `signRaw()` calls, so integrations do NOT need these helpers.
 *
 * Use them only when you want to:
 *  - show the user beforehand how a signature will be made (`signingStatus`),
 *  - let the user prepare (onboard / renew) the remote signing certificate up front (`prepareSigning`),
 *  - sign many hashes with a single esign consent (`signBulk`),
 *  - show esign health information in a support page (`bosaStatus`).
 */
import {T1CLibException} from '../../../../../core/exceptions/CoreExceptions';
import {T1CResponse} from '../../../../../core/service/CoreModel';

/** How a signature for this eID would be made right now. */
export type BosaSigningSource = 'card' | 'bosa' | 'none';

/** What the user (or the application) has to do before a BOSA signature can be made. */
export type BosaSigningAction = 'retrieve' | 'confirm' | 'install' | 'start' | 'update';

/** Summary of the remote signing certificate. Never contains the cardholder's name or national number. */
export class BosaCertificateSummary {
  constructor(
    public issuer: string,
    public keyType: string,
    /** Unix seconds */
    public notBefore: number,
    /** Unix seconds */
    public notAfter: number,
  ) {}
}

export class BosaSigningStatus {
  constructor(
    public source: BosaSigningSource,
    public bosaEnabled: boolean,
    public bosaInstalled: boolean,
    public bosaRunning: boolean,
    public certificate?: BosaCertificateSummary,
    public action?: BosaSigningAction,
    public reason?: string,
  ) {}
}

export class BosaSigningStatusResponse extends T1CResponse {
  constructor(public data: BosaSigningStatus, public success: boolean) {
    super(success, data);
  }
}

export interface BosaPrepareSigningOptions {
  /** Seconds the connector waits for the user to finish in esign (connector default when omitted). */
  timeout?: number;
}

export interface BosaBulkHash {
  /** Base64 encoded SHA-256, SHA-384 or SHA-512 hash. */
  data: string;
  /** Document name shown to the user in the esign consent dialog. */
  docName?: string;
}

export interface BosaSignBulkData {
  /** Hashes to sign, in order. The connector splits them in esign requests of at most 50 hashes. */
  hashes: BosaBulkHash[];
  /** Optional check of the hash length: 'sha2_256' | 'sha2_384' | 'sha2_512' (or 'sha256' | 'sha384' | 'sha512'). */
  algorithm?: string;
  /** Seconds to wait for esign per request (connector default when omitted). */
  timeout?: number;
}

export class BosaSignBulkResult {
  constructor(
    /** Base64 signatures in the order of the hashes (raw r||s, same format as an eID 1.8 `sign()`). */
    public signatures: string[],
    /** 'bosa' */
    public signatureSource: string,
    /** Number of esign requests (and so user consents) it took. */
    public requests: number,
  ) {}
}

export class BosaSignBulkResponse extends T1CResponse {
  constructor(public data: BosaSignBulkResult, public success: boolean) {
    super(success, data);
  }
}

export interface BosaStatusOptions {
  /** Re-run detection, the esign version check and (Windows) the pipe check. Slower. */
  refresh?: boolean;
}

/**
 * esign health block, as shown in the desktop Diagnostics page. The shape follows the
 * connector version and may gain fields; treat it as informational.
 */
export class BosaStatusResponse extends T1CResponse {
  constructor(public data: any, public success: boolean) {
    super(success, data);
  }
}

/** Stable BOSA error names, available on `T1CLibException.error` for BOSA errors. */
export const BosaErrorCodes = {
  BOSA_NOT_AVAILABLE: '820001',
  BOSA_NOT_RUNNING: '820002',
  BOSA_OUTDATED: '820003',
  BOSA_BUSY: '820004',
  BOSA_CERT_REQUIRED: '820005',
  BOSA_CANCELLED: '820006',
  BOSA_BACKEND_ERROR: '820007',
  BOSA_NOT_ALLOWED: '820008',
  BOSA_NO_SLOTS: '820009',
  BOSA_CERT_AMBIGUOUS: '820010',
  BOSA_TIMEOUT: '820011',
  BOSA_CARD_ERROR: '820012',
  BOSA_BULK_LIMIT: '820013',
  BOSA_ERROR: '820014',
  BOSA_MULTI_SESSION_DENIED: '820015',
  BOSA_VIRTUAL_READER: '820016',
} as const;

/** True when the exception is a BOSA esign error (codes 820001-820016). */
export function isBosaError(e: any): boolean {
  if (!e) return false;
  if (typeof e.error === 'string' && e.error.startsWith('BOSA_')) return true;
  const code = String(e.code ?? '');
  return /^8200(0[1-9]|1[0-6])$/.test(code);
}

/**
 * OPTIONAL BOSA esign helpers on `client.beid(readerId)`. Require Trust1Connector 4.0.0 or later;
 * on older connectors they reject with code '112999' ("Functionality not found").
 */
export interface AbstractEidBeBosa {
  /** OPTIONAL. How a signature for the eID in this reader would be made now (card / BOSA / not yet possible). */
  signingStatus(callback?: (error: T1CLibException, data: BosaSigningStatusResponse) => void): Promise<BosaSigningStatusResponse>;
  /** OPTIONAL. Make sure this eID 1.8 has a valid BOSA signing certificate (opens esign onboarding/renewal when needed). */
  prepareSigning(options?: BosaPrepareSigningOptions, callback?: (error: T1CLibException, data: BosaSigningStatusResponse) => void): Promise<BosaSigningStatusResponse>;
  /** OPTIONAL. Sign many hashes with one esign consent per 50 hashes (eID 1.8 on the BOSA path only). */
  signBulk(body: BosaSignBulkData, callback?: (error: T1CLibException, data: BosaSignBulkResponse) => void): Promise<BosaSignBulkResponse>;
  /** OPTIONAL. esign health information for support pages. */
  bosaStatus(options?: BosaStatusOptions, callback?: (error: T1CLibException, data: BosaStatusResponse) => void): Promise<BosaStatusResponse>;
}
