import { CoreService } from './service/CoreService';
import { LocalConnection } from './client/Connection';
import { T1CLibException } from './exceptions/CoreExceptions';
import { AbstractEidGeneric } from '../modules/smartcards/token/eid/generic/EidGenericModel';
import { AbstractEidBE } from '../modules/smartcards/token/eid/be/EidBeModel';
import { AbstractEidBeBosa } from '../modules/smartcards/token/eid/be/EidBeBosaModel';
import { AbstractAventra } from '../modules/smartcards/token/pki/aventra4/AventraModel';
import { AbstractOberthur73 } from '../modules/smartcards/token/pki/oberthur73/OberthurModel';
import { T1CConfig } from './T1CConfig';
import { Polyfills } from '../util/Polyfills';
import { ModuleFactory } from '../modules/ModuleFactory';
import { AbstractIdemia } from '../modules/smartcards/token/pki/idemia82/IdemiaModel';
import { AbstractEmv } from '../modules/smartcards/payment/emv/EmvModel';
import { AbstractFileExchange } from '../modules/file/fileExchange/FileExchangeModel';
import { AbstractRemoteLoading } from '../modules/hsm/remoteloading/RemoteLoadingModel';
import { AbstractPaymentGeneric } from '../modules/smartcards/payment/generic/PaymentGenericModel';
import { AbstractCrelan } from '../modules/smartcards/payment/crelan/CrelanModel';
import {
  AbstractEidLux,
  PinType,
} from '../modules/smartcards/token/eid/lux/EidLuxModel';
import { AbstractWacom } from '../modules/wacom/WacomModel';
import { AbstractEidDiplad } from '../modules/smartcards/token/eid/diplad/EidDipladModel';
import { AbstractRawPrint } from '../modules/print/rawprint/RawPrintModel';
import { AbstractCertigna } from '../modules/smartcards/token/pki/certigna/CertignaModel';
import { AbstractCertinomis } from '../modules/smartcards/token/pki/certinomis/CertinomisModel';
import { ConsentUtil } from '../util/ConsentUtil';
import { AbstractDNIe } from '../modules/smartcards/token/pki/dnie/DNIeModel';
import { AbstractSafenet } from '../modules/smartcards/token/pki/safenet/SafenetModel';
import { AbstractEherkenning } from '../modules/smartcards/token/pki/eHerkenning/eHerkenningModel';
import { AbstractJcop } from '../modules/smartcards/token/pki/jcop/JcopModel';
import { AbstractAirbus } from '../modules/smartcards/token/pki/airbus/AirbusModel';
import { AbstractLuxTrust } from '../modules/smartcards/token/eid/luxtrust/LuxTrustModel';
import { AbstractCamerfirma } from '../modules/smartcards/token/pki/camerfirma/CamerfirmaModel';
import { AbstractChambersign } from '../modules/smartcards/token/pki/chambersign/ChambersignModel';
import { ConnectorKeyUtil } from '../util/ConnectorKeyUtil';
import { Abstractx509 } from '../modules/x509/x509Model';
import { AbstractTruststore } from '../modules/truststore/truststoreModel';
import { AbstractPkcs11 } from '../modules/smartcards/token/pki/pkcs11/Pkcs11Model';
import { AbstractSimpleSign } from '../modules/simplesign/simpleSignModel';
import { AbstractVdds } from '../modules/file/vdds/VddsModel';
import {
  ensureLocalNetworkAccess,
  isLoopbackConnectorUrl,
  LOCAL_NETWORK_ACCESS_DENIED_CODE,
} from '../util/LocalNetworkAccess';

const urlVersion = '/v3';
const semver = require('semver');

/** Prefix used for all SDK console messages so they are easy to filter. */
const LOG_PREFIX = '[Trust1Connector SDK]';

export class T1CClient {
  private localConfig: T1CConfig;
  private moduleFactory: ModuleFactory;
  private coreService: CoreService;
  private connection: LocalConnection;

  public constructor(cfg: T1CConfig) {
    this.localConfig = cfg;
    this.connection = new LocalConnection(this.localConfig);
    // this.authConnection = new LocalAuthConnection(this.localConfig);
    this.moduleFactory = new ModuleFactory(
      this.localConfig.t1cApiUrl + urlVersion,
      this.connection
    );
    this.coreService = new CoreService(
      this.localConfig.t1cApiUrl,
      this.connection
    );
  }

  public static checkPolyfills() {
    Polyfills.check();
  }

  /**
   * Initialisation flow
   * 1. get public key of the registry
   * 2. get info of registry
   * 3. consent or validate
   * 4. initialize new instance to api
   * 5. get public key of api
   * 6. get info of api
   * 7. done
   *
   * If the call towards the public key fails. We give back an error. TODO Custom error code for this
   *
   * Initializing the TrustConnector can be done with both requiring explicit consent or having it optional
   * The optional consent is a feature that is available in the Trust1Connector and must be enabled there.
   *
   * This function takes into account this optional value. When this is enabled it will implicitly use the first
   * agent that is available in the registry. To support multiple agents a consent flow is required
   *
   * used from version > 3.5
   */
  public static async initialize(
    cfg: T1CConfig,
    callback?: (error?: T1CLibException, client?: T1CClient) => void
  ): Promise<T1CClient> {
    return new Promise(
      async (
        resolve: (value: PromiseLike<T1CClient> | T1CClient) => void,
        reject: (reason?: any) => void
      ) => {
        try {
          const config = await this.getActiveConnectorConfig(cfg);
          let _client = new T1CClient(config);
          try {
            ConnectorKeyUtil.clearPubKey();
            _client.core().getDevicePublicKey();
            const infoRes = await _client.core().info();
            _client.config().version = infoRes.t1CInfoAPI?.version;
            if (infoRes.t1CInfoAPI?.service?.deviceType === 'PROXY') {
              if (
                infoRes.t1CInfoAPI?.service?.distributionServiceUrl &&
                infoRes.t1CInfoAPI.service.dsRegistryActivated
              ) {
                _client.config().dsUrl =
                  infoRes.t1CInfoAPI.service.distributionServiceUrl;
              }
              if (infoRes.t1CInfoUser?.hostName) {
                _client.config().deviceHostName = infoRes.t1CInfoUser.hostName;
              }
              this.init(
                resolve,
                reject,
                _client.config(),
                callback,
                infoRes.t1CInfoAPI.optionalConsent
              );
            } else {
              _client.coreService.getDevicePublicKey();
              resolve(_client);
            }
          } catch (err) {
            if (callback && typeof callback === 'function') {
              callback(
                new T1CLibException(
                  '112999',
                  'Failed to contact the Trust1Connector',
                  _client
                ),
                _client
              );
            }
            reject(
              new T1CLibException(
                '112999',
                'Failed to contact the Trust1Connector',
                _client
              )
            );
          }
        } catch (error) {
          let _client = new T1CClient(cfg);
          if (
            error instanceof T1CLibException &&
            error.code === LOCAL_NETWORK_ACCESS_DENIED_CODE
          ) {
            if (callback && typeof callback === 'function') {
              callback(error, _client);
            }
            reject(error);
            return;
          }
          if (callback && typeof callback === 'function') {
            callback(
              new T1CLibException(
                '112999',
                'Failed to contact the Trust1Connector',
                _client
              ),
              _client
            );
          }
          reject(
            new T1CLibException(
              '112999',
              'Failed to contact the Trust1Connector',
              _client
            )
          );
        }
      }
    );
  }

  // get core services
  public core = (): CoreService => {
    return this.coreService;
  };
  // get core config
  public config = (): T1CConfig => {
    return this.localConfig;
  };

  // get plugin factory
  public mf = (): ModuleFactory => {
    return this.moduleFactory;
  };
  public generic = (
    reader_id: string,
    pin?: string,
    pinType?: PinType
  ): AbstractEidGeneric => {
    return this.moduleFactory.createEidGeneric(reader_id, pin, pinType);
  };

  public paymentGeneric = (reader_id: string): AbstractPaymentGeneric => {
    return this.moduleFactory.createPaymentGeneric(reader_id);
  };

  public fileex = (): AbstractFileExchange => {
    return this.moduleFactory.createFileExchange();
  };

  public rawprint = (): AbstractRawPrint => {
    return this.moduleFactory.createRawPrint();
  };

  public beid = (reader_id: string): AbstractEidBE & AbstractEidBeBosa => {
    return this.moduleFactory.createEidBE(reader_id);
  };

  public remoteloading = (reader_id: string): AbstractRemoteLoading => {
    return this.moduleFactory.createRemoteLoading(reader_id);
  };

  public emv = (reader_id: string): AbstractEmv => {
    return this.moduleFactory.createEmv(reader_id);
  };

  public crelan = (reader_id: string): AbstractCrelan => {
    return this.moduleFactory.createCrelan(reader_id);
  };

  // get instance for Aventra
  public aventra = (reader_id: string): AbstractAventra => {
    return this.moduleFactory.createAventra(reader_id);
  };

  // get instance for Oberthur
  public oberthur = (reader_id: string): AbstractOberthur73 => {
    return this.moduleFactory.createOberthur(reader_id);
  };

  // get instance for Oberthur
  public idemia = (reader_id: string): AbstractIdemia => {
    return this.moduleFactory.createIdemia(reader_id);
  };

  public luxeid = (
    reader_id: string,
    pin: string,
    pin_type: PinType
  ): AbstractEidLux => {
    return this.moduleFactory.createEidLUX(reader_id, pin, pin_type);
  };

  public wacom = (): AbstractWacom => {
    return this.moduleFactory.createWacom();
  };

  public diplad = (reader_id: string): AbstractEidDiplad => {
    return this.moduleFactory.createEidDiplad(reader_id);
  };

  public certigna = (reader_id: string): AbstractCertigna => {
    return this.moduleFactory.createCertigna(reader_id);
  };

  public certinomis = (reader_id: string): AbstractCertinomis => {
    return this.moduleFactory.createCertinomis(reader_id);
  };

  public dnie = (reader_id: string): AbstractDNIe => {
    return this.moduleFactory.createDNIe(reader_id);
  };

  public safenet = (reader_id: string): AbstractSafenet => {
    return this.moduleFactory.createSafenet(reader_id);
  };

  public eherkenning = (reader_id: string): AbstractEherkenning => {
    return this.moduleFactory.createEherkenning(reader_id);
  };

  public jcop = (reader_id: string): AbstractJcop => {
    return this.moduleFactory.createJcop(reader_id);
  };

  public airbus = (reader_id: string): AbstractAirbus => {
    return this.moduleFactory.createAirbus(reader_id);
  };

  public luxtrust = (reader_id: string): AbstractLuxTrust => {
    return this.moduleFactory.createLuxTrust(reader_id);
  };

  public camerfirma = (reader_id: string): AbstractCamerfirma => {
    return this.moduleFactory.createCamerfirma(reader_id);
  };

  public chambersign = (reader_id: string): AbstractChambersign => {
    return this.moduleFactory.createChambersign(reader_id);
  };

  public pkcs11 = (reader_id: string): AbstractPkcs11 => {
    return this.moduleFactory.createPkcs11(reader_id);
  };

  public x509 = (): Abstractx509 => {
    return this.moduleFactory.createx509();
  };

  public truststore = (): AbstractTruststore => {
    return this.moduleFactory.createTruststore();
  };

  public simplesign = (): AbstractSimpleSign => {
    return this.moduleFactory.createSimpleSign();
  };

  public vdds = (): AbstractVdds => {
    return this.moduleFactory.createVdds();
  };

  /**
   * Initialise function that is used by versions higher than 3.5.0
   */
  private static init(
    resolve: (value: PromiseLike<T1CClient> | T1CClient) => void,
    reject: (reason?: any) => void,
    cfg: T1CConfig,
    callback?: (error?: T1CLibException, client?: T1CClient) => void,
    optionalConsent?: boolean
  ) {
    // base client config
    let _client = new T1CClient(cfg);
    if (optionalConsent) {
      T1CClient.optionalFlow(_client, resolve, reject, callback);
    } else {
      const currentConsent = ConsentUtil.getRawConsent(
        cfg.applicationDomain + '::' + cfg.t1cApiUrl
      );
      if (currentConsent != null) {
        // Validate
        _client
          .core()
          .validateConsent()
          .then(
            validateRes => {
              resolve(validateRes);
            },
            err => {
              if (!callback || typeof callback !== 'function') {
                callback = function () { };
              }
              callback(
                new T1CLibException(
                  '814501',
                  err.description ? err.description : 'No valid consent',
                  _client
                ),
                undefined
              );
              reject(
                new T1CLibException(
                  '814501',
                  err.description ? err.description : 'No valid consent',
                  _client
                )
              );
            }
          );
      } else {
        // Consent required
        let error = new T1CLibException('814501', 'Consent required', _client);
        if (callback && typeof callback === 'function') {
          callback(error, undefined);
        }
        reject(error);
      }
    }
  }

  private static optionalFlow(
    _client: T1CClient,
    resolve: (value: PromiseLike<T1CClient> | T1CClient) => void,
    reject: (reason?: any) => void,
    callback?: (error?: T1CLibException, client?: T1CClient) => void
  ) {
    // create a client based upon the first agent it can find.
    _client
      .core()
      .getAgents()
      .then(
        agentResponse => {
          if (agentResponse.data.length > 0) {
            _client.connection.cfg.t1cApiPort = agentResponse.data[0].apiPort;
            const newClient = new T1CClient(_client.connection.cfg);
            newClient.core().getDevicePublicKey();
            if (callback && typeof callback === 'function') {
              callback(undefined, newClient);
            }
            resolve(newClient);
          } else {
            let error = new T1CLibException(
              '112999',
              'No agents connected',
              _client
            );
            if (callback && typeof callback === 'function') {
              callback(error, undefined);
            }
            reject(error);
          }
        },
        err => {
          let error = new T1CLibException(
            '112999',
            'Could not retrieve agent information',
            _client
          );
          if (callback && typeof callback === 'function') {
            callback(error, undefined);
          }
          reject(error);
        }
      );
  }

  // Random generation for copy to clipboard
  public static generateConsentToken(): string {
    const prefix = '::t1c::miksa::';
    const length = 32;
    let result = '';
    const characters =
      'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const charactersLength = characters.length;
    for (var i = 0; i < length; i++) {
      result += characters.charAt(Math.floor(Math.random() * charactersLength));
    }
    return prefix + result;
  }

  /**
   * Iterates over all configured connection endpoints in order and returns
   * the first T1CConfig that successfully reaches the Trust1Connector.
   *
   * Connection order is determined by T1CConfig: the customer-provided URL is
   * always tried first; https://localhost is automatically appended as the
   * last-resort fallback (added in T1CConfig constructor).
   *
   * A clear message is written to the browser console at every step so
   * integrators can easily trace which endpoint is being used.
   */
  private static async getActiveConnectorConfig(
    cfg: T1CConfig
  ): Promise<T1CConfig> {
    const connections = cfg.t1cApiConnections;

    for (let i = 0; i < connections.length; i++) {
      const item = connections[i];
      const targetUrl = `${item.url}:${item.port}`;
      const isLocalhost = isLoopbackConnectorUrl(targetUrl);

      if (i === 0) {
        console.log(
          `${LOG_PREFIX} Attempting connection to configured URL: ${targetUrl}`
        );
      } else if (isLocalhost) {
        console.warn(
          `${LOG_PREFIX} Primary URL unreachable. Falling back to localhost: ${targetUrl}`
        );
      } else {
        console.warn(
          `${LOG_PREFIX} Previous URL unreachable. Trying next endpoint: ${targetUrl}`
        );
      }

      cfg.t1cApiUrl = item.url;
      cfg.t1cApiPort = item.port;

      try {
        // This fetch is deliberately performed before axios.info(): Chrome
        // and Edge may block the request before it reaches Trust1Connector.
        // Firefox and older browsers return unsupported and keep the legacy
        // connection flow unchanged.
        if (isLocalhost) {
          await ensureLocalNetworkAccess(targetUrl);
        }

        const client = new T1CClient(cfg);
        await client.core().info();
        console.log(
          `${LOG_PREFIX} Successfully connected to: ${targetUrl}`
        );
        return cfg;
      } catch (error) {
        if (
          error instanceof T1CLibException &&
          error.code === LOCAL_NETWORK_ACCESS_DENIED_CODE
        ) {
          throw error;
        }
        console.warn(`${LOG_PREFIX} Connection failed for: ${targetUrl}`);
        // Do not fail; let the loop try the next configured endpoint.
      }
    }

    console.error(
      `${LOG_PREFIX} All connection attempts exhausted — Trust1Connector is not reachable.`
    );
    throw new T1CLibException(
      '112999',
      'Failed to contact the Trust1Connector',
      new T1CClient(cfg)
    );
  }
}
