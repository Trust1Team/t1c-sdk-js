import {LocalConnection} from '../../../../../core/client/Connection';
import {T1CLibException} from '../../../../../core/exceptions/CoreExceptions';
import {
    TokenAddressResponse, TokenAuthenticateResponse,
    TokenBiometricDataResponse, TokenPictureResponse, TokenSignResponse,
    TokenAlgorithmReferencesResponse,
} from '../generic/EidGenericModel';
import {
    BoolDataResponse,
    TokenCertificateResponse,
    DataObjectResponse, TokenInfoResponse,
    T1CResponse, TokenAllCertsResponse, TokenCertificateExtendedResponse, TokenAllCertsExtendedResponse,
    TokenVersionResponse
} from "../../../../../core/service/CoreModel";
import {RequestHandler} from '../../../../../util/RequestHandler';
import {TokenAuthenticateOrSignData, TokenVerifyPinData} from '../../TokenCard';
import {AbstractEidBE} from "./EidBeModel";
import {Options} from "../../../Card";
import {ResponseHandler} from "../../../../../util/ResponseHandler";
import {CertParser} from "../../../../../util/CertParser";
import {ConnectorKeyUtil} from "../../../../../..";
import {
    AbstractEidBeBosa,
    BosaPrepareSigningOptions,
    BosaSignBulkData,
    BosaSignBulkResponse,
    BosaSigningStatusResponse,
    BosaStatusOptions,
    BosaStatusResponse
} from "./EidBeBosaModel";

const semver = require('semver');

export class EidBe implements AbstractEidBE, AbstractEidBeBosa {
    static PATH_TOKEN_APP = '/apps/token';
    static PATH_READERS = '/readers';
    static ALL_DATA = '/all-data';
    static ALL_CERTIFICATES = '/cert-list';
    static CERT_ROOT = '/root-cert';
    static CERT_AUTHENTICATION = '/authentication-cert';
    static CERT_NON_REPUDIATION = '/nonrepudiation-cert';
    static CERT_ENCRYPTION = '/encryption-cert';
    static CERT_INTERMEDIATE = '/intermediate-certs';
    static RN_DATA = '/biometric';
    static ADDRESS = '/address';
    static PHOTO = '/picture';
    static TOKEN = '/info';
    static VERSION = '/version';
    static VERIFY_PIN = '/verify-pin';
    static SIGN_DATA = '/sign';
    static SIGN_RAW_DATA = '/sign_raw';
    static AUTHENTICATE = '/authenticate';
    static VERIFY_PRIV_KEY_REF = 'non-repudiation';
    static SUPPORTED_ALGOS = '/supported-algorithms';
    static RESET_BULK_PIN = "/reset-bulk-pin"
    // OPTIONAL BOSA esign endpoints (Trust1Connector 4.0.0+)
    static BOSA_SIGNING_STATUS = '/signing-status';
    static BOSA_PREPARE_SIGNING = '/prepare-signing';
    static BOSA_SIGN_BULK = '/sign-bulk';
    static BOSA_STATUS = '/modules/bosa/status';
    static BOSA_MIN_CONNECTOR_VERSION = '4.0.0';

    constructor(
        protected baseUrl: string,
        protected containerUrl: string,
        protected connection: LocalConnection,
        protected reader_id: string
    ) {
    }

    signRaw(body: TokenAuthenticateOrSignData, bulk?: boolean | undefined, callback?: ((error: T1CLibException, data: TokenSignResponse) => void) | undefined): Promise<TokenSignResponse> {
        body.pin = ConnectorKeyUtil.encryptData(body.pin, this.connection.cfg.version)
        body.base64Encoded = true;
        return this.connection.post(
          this.baseUrl,
          this.tokenApp(EidBe.SIGN_RAW_DATA, true),
          body,
          this.getBulkSignQueryParams(bulk),
          undefined,
          callback
        );
    }

    public allData(
        options: string[] | Options,
        callback?: (error: T1CLibException, data: DataObjectResponse) => void
    ): Promise<DataObjectResponse> {
        // @ts-ignore
        const requestOptions = RequestHandler.determineOptionsWithFilter(options);
        return this.connection.get(
            this.baseUrl,
            this.tokenApp(EidBe.ALL_DATA, true),
            requestOptions.params,
            callback
        );
    }

    public biometric(
        callback?: (error: T1CLibException, data: TokenBiometricDataResponse) => void
    ): Promise<TokenBiometricDataResponse> {
        return this.connection.get(
            this.baseUrl,
            this.tokenApp(EidBe.RN_DATA, true),
            undefined,
            undefined,
            callback
        );
    }

    public address(
        callback?: (error: T1CLibException, data: TokenAddressResponse) => void
    ): Promise<TokenAddressResponse> {
        return this.connection.get(
            this.baseUrl,
            this.tokenApp(EidBe.ADDRESS, true),
            undefined,
            undefined,
            callback
        );
    }

    public tokenData(
        callback?: (error: T1CLibException, data: TokenInfoResponse) => void
    ): Promise<TokenInfoResponse> {
        return this.connection.get(
            this.baseUrl,
            this.tokenApp(EidBe.TOKEN, true),
            undefined,
            undefined,
            callback
        );
    }

    public tokenVersion(
        callback?: (error: T1CLibException, data: TokenVersionResponse) => void
    ): Promise<TokenVersionResponse> {
        return this.connection.get(
            this.baseUrl,
            this.tokenApp(EidBe.VERSION, true),
            undefined,
            undefined,
            callback
        );
    }
    public picture(
        callback?: (error: T1CLibException, data: TokenPictureResponse) => void
    ): Promise<TokenPictureResponse> {
        return this.connection.get(
            this.baseUrl,
            this.tokenApp(EidBe.PHOTO, true),
            undefined,
            undefined,
            callback
        );
    }

    public rootCertificate(
        
        callback?: (error: T1CLibException, data: TokenCertificateResponse) => void
    ): Promise<TokenCertificateResponse> {
        return this.connection.get(
            this.baseUrl,
            this.tokenApp(EidBe.CERT_ROOT, true),
            undefined,
            undefined,
            callback
        ).then((res: TokenCertificateResponse | TokenCertificateExtendedResponse) => {
            if (semver.lt(semver.coerce(this.connection.cfg.version).version, '3.6.0')) {
                return CertParser.processTokenCertificate(<TokenCertificateResponse>res, callback)
            } else {
                return CertParser.processTokenCertificate36(<TokenCertificateExtendedResponse>res, callback)
            }
        }).catch(error => {
            return ResponseHandler.error(error, callback);
        });
    }

    public intermediateCertificates(
        callback?: (error: T1CLibException, data: TokenCertificateResponse) => void
    ): Promise<TokenCertificateResponse> {
        return this.connection.get(
            this.baseUrl,
            this.tokenApp(EidBe.CERT_INTERMEDIATE, true),
            undefined,
            undefined,
            callback
        ).then((res: TokenCertificateResponse | TokenCertificateExtendedResponse) => {
             if (semver.lt(semver.coerce(this.connection.cfg.version).version, '3.6.0')) {
                return CertParser.processTokenCertificate(<TokenCertificateResponse>res, callback)
            } else {
                return CertParser.processTokenCertificate36(<TokenCertificateExtendedResponse>res, callback)
            }
        }).catch(error => {
            return ResponseHandler.error(error, callback);
        });
    }

    public authenticationCertificate(
        callback?: (error: T1CLibException, data: TokenCertificateResponse) => void
    ): Promise<TokenCertificateResponse> {
        return this.connection.get(
            this.baseUrl,
            this.tokenApp(EidBe.CERT_AUTHENTICATION, true),
            undefined,
            undefined,
            callback
        ).then((res: TokenCertificateResponse | TokenCertificateExtendedResponse) => {
            if (semver.lt(semver.coerce(this.connection.cfg.version).version, '3.6.0')) {
                return CertParser.processTokenCertificate(<TokenCertificateResponse>res, callback)
            } else {
                return CertParser.processTokenCertificate36(<TokenCertificateExtendedResponse>res, callback)
            }
        }).catch(error => {
            return ResponseHandler.error(error, callback);
        });
    }

    public nonRepudiationCertificate(
        callback?: (error: T1CLibException, data: TokenCertificateResponse) => void
    ): Promise<TokenCertificateResponse> {
        return this.connection.get(
            this.baseUrl,
            this.tokenApp(EidBe.CERT_NON_REPUDIATION, true),
            undefined,
            undefined,
            callback
        ).then((res: TokenCertificateResponse | TokenCertificateExtendedResponse) => {
             if (semver.lt(semver.coerce(this.connection.cfg.version).version, '3.6.0')) {
                return CertParser.processTokenCertificate(<TokenCertificateResponse>res, callback)
            } else {
                return CertParser.processTokenCertificate36(<TokenCertificateExtendedResponse>res, callback)
            }
        }).catch(error => {
            return ResponseHandler.error(error, callback);
        });
    }

    public encryptionCertificate(
        callback?: (error: T1CLibException, data: TokenCertificateResponse) => void
    ): Promise<TokenCertificateResponse> {
        return this.connection.get(
            this.baseUrl,
            this.tokenApp(EidBe.CERT_ENCRYPTION, true),
            undefined,
            undefined,
            callback
        ).then((res: TokenCertificateResponse | TokenCertificateExtendedResponse) => {
             if (semver.lt(semver.coerce(this.connection.cfg.version).version, '3.6.0')) {
                return CertParser.processTokenCertificate(<TokenCertificateResponse>res, callback)
            } else {
                return CertParser.processTokenCertificate36(<TokenCertificateExtendedResponse>res, callback)
            }
        }).catch(error => {
            return ResponseHandler.error(error, callback);
        });
    }

    public allCerts(
      options?: string[] | Options,
      callback?: (error: T1CLibException, data: TokenAllCertsResponse) => void
    ): Promise<TokenAllCertsResponse> {
        // @ts-ignore
        const reqOptions = RequestHandler.determineOptionsWithFilter(options);
        return this.connection.get(
          this.baseUrl,
          this.tokenApp(EidBe.ALL_CERTIFICATES, true),
          reqOptions.params,
          callback
        ).then((res: TokenAllCertsResponse | TokenAllCertsExtendedResponse) => {
             if (semver.lt(semver.coerce(this.connection.cfg.version).version, '3.6.0')) {
                return CertParser.processTokenAllCertificates(<TokenAllCertsResponse>res, callback)
            } else {
                return CertParser.processTokenAllCertificates36(<TokenAllCertsExtendedResponse>res, callback)
            }
        }).catch(error => {
            return ResponseHandler.error(error, callback);
        });
    }


    public rootCertificateExtended(
      callback?: (error: T1CLibException, data: TokenCertificateExtendedResponse) => void
    ): Promise<TokenCertificateExtendedResponse> {
        return this.connection.get(
          this.baseUrl,
          this.tokenApp(EidBe.CERT_ROOT, true),
          undefined,
          undefined,
          callback
        ).then((res: TokenCertificateExtendedResponse) => {
            return CertParser.processExtendedTokenCertificate(res, callback)
        }).catch(error => {
            return ResponseHandler.error(error, callback);
        });
    }

    public intermediateCertificatesExtended(
      callback?: (error: T1CLibException, data: TokenCertificateExtendedResponse) => void
    ): Promise<TokenCertificateExtendedResponse> {
        return this.connection.get(
          this.baseUrl,
          this.tokenApp(EidBe.CERT_INTERMEDIATE, true),
          undefined,
          undefined,
          callback
        ).then((res: TokenCertificateExtendedResponse) => {
           return CertParser.processExtendedTokenCertificate(res, callback)
        }).catch(error => {
            return ResponseHandler.error(error, callback);
        });
    }

    public authenticationCertificateExtended(
      
      callback?: (error: T1CLibException, data: TokenCertificateExtendedResponse) => void
    ): Promise<TokenCertificateExtendedResponse> {
        return this.connection.get(
          this.baseUrl,
          this.tokenApp(EidBe.CERT_AUTHENTICATION, true),
          undefined,
          undefined,
          callback
        ).then((res: TokenCertificateExtendedResponse) => {
           return CertParser.processExtendedTokenCertificate(res, callback)
        }).catch(error => {
            return ResponseHandler.error(error, callback);
        });
    }

    public nonRepudiationCertificateExtended(
      callback?: (error: T1CLibException, data: TokenCertificateExtendedResponse) => void
    ): Promise<TokenCertificateExtendedResponse> {
        return this.connection.get(
          this.baseUrl,
          this.tokenApp(EidBe.CERT_NON_REPUDIATION, true),
          undefined,
          undefined,
          callback
        ).then((res: TokenCertificateExtendedResponse) => {
           return CertParser.processExtendedTokenCertificate(res, callback)
        }).catch(error => {
            return ResponseHandler.error(error, callback);
        });
    }

    public encryptionCertificateExtended(
      callback?: (error: T1CLibException, data: TokenCertificateExtendedResponse) => void
    ): Promise<TokenCertificateExtendedResponse> {
        return this.connection.get(
          this.baseUrl,
          this.tokenApp(EidBe.CERT_ENCRYPTION, true),
          undefined,
          undefined,
          callback
        ).then((res: TokenCertificateExtendedResponse) => {
           return CertParser.processExtendedTokenCertificate(res, callback)
        }).catch(error => {
            return ResponseHandler.error(error, callback);
        });
    }

    public allCertsExtended(
      
      options?: string[] | Options,
      callback?: (error: T1CLibException, data: TokenAllCertsExtendedResponse) => void
    ): Promise<TokenAllCertsExtendedResponse> {
        // @ts-ignore
        const reqOptions = RequestHandler.determineOptionsWithFilter(options);
        return this.connection.get(
          this.baseUrl,
          this.tokenApp(EidBe.ALL_CERTIFICATES, true),
          reqOptions.params,
          callback
        ).then((res: TokenAllCertsExtendedResponse ) => {
            return CertParser.processExtendedTokenAllCertificates(res, callback)
        }).catch(error => {
            return ResponseHandler.error(error, callback);
        });
    }


    public allAlgoRefs(
        callback?: (error: T1CLibException, data: TokenAlgorithmReferencesResponse) => void
    ): Promise<TokenAlgorithmReferencesResponse> {
        return this.connection.get(
            this.baseUrl,
            this.tokenApp(EidBe.SUPPORTED_ALGOS, true),
            undefined,
            undefined,
            callback
        );
    }

    public verifyPin(
        body: TokenVerifyPinData,
        callback?: (error: T1CLibException, data: T1CResponse) => void
    ): Promise<T1CResponse> {
        body.pin = ConnectorKeyUtil.encryptData(body.pin, this.connection.cfg.version)
        body.base64Encoded = true;
        return this.connection.post(
            this.baseUrl,
            this.tokenApp(EidBe.VERIFY_PIN, true),
            body,
            undefined,
            undefined,
            callback
        );
    }

    public authenticate(
        body: TokenAuthenticateOrSignData,
        callback?: (error: T1CLibException, data: TokenAuthenticateResponse) => void
    ): Promise<TokenAuthenticateResponse> {
        body.pin = ConnectorKeyUtil.encryptData(body.pin, this.connection.cfg.version)
        body.base64Encoded = true;
        return this.connection.post(
            this.baseUrl,
            this.tokenApp(EidBe.AUTHENTICATE, true),
            body,
            undefined,
            undefined,
            callback
        );
    }


    public sign(
        body: TokenAuthenticateOrSignData,
        bulk?: boolean,
        callback?: (error: T1CLibException, data: TokenSignResponse) => void
    ): Promise<TokenSignResponse> {
        body.pin = ConnectorKeyUtil.encryptData(body.pin, this.connection.cfg.version)
        body.base64Encoded = true;
        return this.connection.post(
            this.baseUrl,
            this.tokenApp(EidBe.SIGN_DATA, true),
            body,
             this.getBulkSignQueryParams(bulk),
            undefined,
            callback
        );
    }

    resetBulkPin(callback?: (error: T1CLibException, data: BoolDataResponse) => void): Promise<BoolDataResponse> {
        return this.connection.get(this.baseUrl, this.tokenApp(EidBe.RESET_BULK_PIN, false), undefined, undefined, callback);
    }

    // ---------------------------------------------------------------------------------
    // OPTIONAL BOSA esign helpers (Trust1Connector 4.0.0+). Not needed for signing:
    // sign() / signRaw() already route eID 1.8 signatures through esign when needed.
    // ---------------------------------------------------------------------------------

    /**
     * OPTIONAL. How a signature for the eID in this reader would be made now.
     * `source` is 'card' (eID 1.7, or BOSA off/unavailable), 'bosa' (esign with a valid
     * remote certificate) or 'none' (BOSA path but not ready yet, see `action`).
     */
    public signingStatus(
        callback?: (error: T1CLibException, data: BosaSigningStatusResponse) => void
    ): Promise<BosaSigningStatusResponse> {
        const unsupported = this.bosaUnsupported(callback);
        if (unsupported) return unsupported;
        return this.connection.get(
            this.baseUrl,
            this.tokenApp(EidBe.BOSA_SIGNING_STATUS, true),
            undefined,
            undefined,
            callback
        );
    }

    /**
     * OPTIONAL. Makes sure this eID 1.8 has a valid BOSA remote signing certificate: when there
     * is none (or it expired) the connector asks esign to retrieve one (onboarding the first time)
     * and waits until the user has finished. Resolves with the signing status afterwards.
     * Rejects with BOSA_NOT_AVAILABLE (820001) for an eID 1.7 or when the BOSA path is not active.
     */
    public prepareSigning(
        options?: BosaPrepareSigningOptions,
        callback?: (error: T1CLibException, data: BosaSigningStatusResponse) => void
    ): Promise<BosaSigningStatusResponse> {
        const unsupported = this.bosaUnsupported(callback);
        if (unsupported) return unsupported;
        const params = options && options.timeout !== undefined ? {timeout: options.timeout} : undefined;
        return this.connection.post(
            this.baseUrl,
            this.tokenApp(EidBe.BOSA_PREPARE_SIGNING, true),
            {},
            params,
            undefined,
            callback
        );
    }

    /**
     * OPTIONAL. Signs many hashes with one esign consent per request of at most 50 hashes.
     * Only for an eID 1.8 on the BOSA path; otherwise rejects with BOSA_NOT_AVAILABLE (820001)
     * and you keep using `sign(body, true)` per hash. No PIN is sent: the user confirms in esign.
     */
    public signBulk(
        body: BosaSignBulkData,
        callback?: (error: T1CLibException, data: BosaSignBulkResponse) => void
    ): Promise<BosaSignBulkResponse> {
        const unsupported = this.bosaUnsupported(callback);
        if (unsupported) return unsupported;
        return this.connection.post(
            this.baseUrl,
            this.tokenApp(EidBe.BOSA_SIGN_BULK, true),
            body,
            undefined,
            undefined,
            callback
        );
    }

    /**
     * OPTIONAL. esign health information (detection, version, certificate state) for support
     * pages, checked for the eID in this reader.
     */
    public bosaStatus(
        options?: BosaStatusOptions,
        callback?: (error: T1CLibException, data: BosaStatusResponse) => void
    ): Promise<BosaStatusResponse> {
        const unsupported = this.bosaUnsupported(callback);
        if (unsupported) return unsupported;
        const params: any = {};
        if (this.reader_id && this.reader_id.length) params.readerId = this.reader_id;
        if (options && options.refresh) params.refresh = true;
        return this.connection.get(
            this.baseUrl,
            EidBe.BOSA_STATUS,
            Object.keys(params).length ? params : undefined,
            undefined,
            callback
        );
    }

    /** Rejects early when the connector version is known and older than 4.0.0. */
    protected bosaUnsupported(callback?: (error: T1CLibException, data: any) => void): Promise<any> | undefined {
        const version = this.connection.cfg && this.connection.cfg.version;
        if (!version) return undefined;
        const coerced = semver.coerce(version);
        if (!coerced || !semver.lt(coerced.version, EidBe.BOSA_MIN_CONNECTOR_VERSION)) return undefined;
        return ResponseHandler.error(
            new T1CLibException('112999', 'BOSA esign functions need Trust1Connector ' + EidBe.BOSA_MIN_CONNECTOR_VERSION + ' or later (connector ' + version + ')'),
            callback
        );
    }

    // resolves the reader_id in the base URL
    protected tokenApp(path?: string, includeReaderId?: boolean): string {
        let suffix = this.containerUrl;
        suffix += EidBe.PATH_TOKEN_APP;
        if (this.reader_id && this.reader_id.length && includeReaderId) {
            suffix += EidBe.PATH_READERS + '/' + this.reader_id;
        }
        if (path && path.length) {
            suffix += path.startsWith('/') ? path : '/' + path;
        }
        return suffix;
    }

    protected getBulkSignQueryParams(bulk?: boolean): any {
        return {bulk: bulk === true};
    }
}
