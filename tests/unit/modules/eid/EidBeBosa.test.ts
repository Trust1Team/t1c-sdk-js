import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { EidBe } from '../../../../src/scripts/modules/smartcards/token/eid/be/EidBe';
import { BosaErrorCodes, isBosaError } from '../../../../src/scripts/modules/smartcards/token/eid/be/EidBeBosaModel';
import { LocalConnection } from '../../../../src/scripts/core/client/Connection';
import { CertParser } from '../../../../src/scripts/util/CertParser';
import { makeConfig, makeConnection, TEST_BASE_URL } from '../../../__fixtures__/mockConfig';

const READER_ID = 'reader-bosa-1';
const CONTAINER_URL = '/modules/beid';
const READER_PATH = `/modules/beid/apps/token/readers/${READER_ID}`;

function v4Connection(version = '4.0.0'): LocalConnection {
  const cfg = makeConfig();
  cfg.version = version;
  return new LocalConnection(cfg);
}

function makeEid(conn: LocalConnection = v4Connection()): EidBe {
  return new EidBe(TEST_BASE_URL, CONTAINER_URL, conn, READER_ID);
}

const signingStatus = {
  success: true,
  data: {
    source: 'bosa', bosaEnabled: true, bosaInstalled: true, bosaRunning: true,
    certificate: { issuer: 'CN=eSign CA eID', keyType: 'EC P-256', notBefore: 1, notAfter: 2 },
  },
};

let mock: MockAdapter;
beforeEach(() => { mock = new MockAdapter(axios); });
afterEach(() => { mock.restore(); });

describe('EidBe BOSA - signingStatus', () => {
  it('GETs .../readers/{id}/signing-status', async () => {
    mock.onGet().reply((config) => {
      expect(config.url).toContain(`${READER_PATH}/signing-status`);
      return [200, signingStatus];
    });
    const res = await makeEid().signingStatus();
    expect(res.data.source).toBe('bosa');
    expect(res.data.certificate?.issuer).toBe('CN=eSign CA eID');
  });

  it('rejects without a request on a 3.x connector', async () => {
    const eid = makeEid(makeConnection()); // 3.7.11
    await expect(eid.signingStatus()).rejects.toMatchObject({ code: '112999' });
    expect(mock.history.get.length).toBe(0);
  });

  it('calls the callback with the version error', async () => {
    const eid = makeEid(v4Connection('3.8.12'));
    const cb = jest.fn();
    await eid.signingStatus(cb).catch(() => {});
    expect(cb).toHaveBeenCalledWith(expect.objectContaining({ code: '112999' }), null);
  });

  it('works when the connector version is unknown', async () => {
    const conn = v4Connection();
    conn.cfg.version = undefined as any;
    mock.onGet().reply(200, signingStatus);
    await expect(makeEid(conn).signingStatus()).resolves.toMatchObject({ success: true });
  });
});

describe('EidBe BOSA - prepareSigning', () => {
  it('POSTs .../prepare-signing with the timeout as query parameter', async () => {
    mock.onPost().reply((config) => {
      expect(config.url).toContain(`${READER_PATH}/prepare-signing`);
      expect(config.params).toEqual({ timeout: 120 });
      return [200, signingStatus];
    });
    const res = await makeEid().prepareSigning({ timeout: 120 });
    expect(res.data.source).toBe('bosa');
  });

  it('sends no query parameters without options', async () => {
    mock.onPost().reply((config) => {
      expect(config.params).toBeUndefined();
      return [200, signingStatus];
    });
    await makeEid().prepareSigning();
  });
});

describe('EidBe BOSA - signBulk', () => {
  it('POSTs the hashes to .../sign-bulk without a PIN', async () => {
    const body = { hashes: [{ data: 'aGFzaDE=', docName: 'a.pdf' }, { data: 'aGFzaDI=' }], algorithm: 'sha2_256' };
    mock.onPost().reply((config) => {
      expect(config.url).toContain(`${READER_PATH}/sign-bulk`);
      const sent = JSON.parse(config.data);
      expect(sent).toEqual(body);
      expect(sent.pin).toBeUndefined();
      return [200, { success: true, data: { signatures: ['c2lnMQ==', 'c2lnMg=='], signatureSource: 'bosa', requests: 1 } }];
    });
    const res = await makeEid().signBulk(body);
    expect(res.data.signatures).toHaveLength(2);
    expect(res.data.requests).toBe(1);
  });

  it('exposes the BOSA error name and origin on the exception', async () => {
    mock.onPost().reply(412, {
      success: false, code: 820005, description: 'No valid eID signing certificate',
      error: 'BOSA_CERT_REQUIRED', origin: 'connector',
    });
    const err = await makeEid().signBulk({ hashes: [{ data: 'aGFzaDE=' }] }).catch((e) => e);
    expect(err.code).toBe(820005);
    expect(err.error).toBe('BOSA_CERT_REQUIRED');
    expect(err.origin).toBe('connector');
    expect(isBosaError(err)).toBe(true);
    expect(String(err.code)).toBe(BosaErrorCodes.BOSA_CERT_REQUIRED);
  });
});

describe('EidBe BOSA - bosaStatus', () => {
  it('GETs /modules/bosa/status with readerId and refresh', async () => {
    mock.onGet().reply((config) => {
      expect(config.url).toBe(`${TEST_BASE_URL}/modules/bosa/status`);
      expect(config.params).toEqual({ readerId: READER_ID, refresh: true });
      return [200, { success: true, data: { path: { state: 'active' } } }];
    });
    const res = await makeEid().bosaStatus({ refresh: true });
    expect(res.data.path.state).toBe('active');
  });
});

describe('Existing errors keep their shape', () => {
  it('non-BOSA errors have no error/origin fields', async () => {
    mock.onAny().reply(400, { success: false, code: 111, description: 'Reader error' });
    const err = await makeEid(makeConnection()).address().catch((e) => e);
    expect(err).toEqual(expect.objectContaining({ code: 111, description: 'Reader error' }));
    expect('error' in err).toBe(false);
    expect('origin' in err).toBe(false);
    expect(isBosaError(err)).toBe(false);
  });

  it('ignores error/origin on non-BOSA codes even when the connector sends them', async () => {
    mock.onAny().reply(400, { success: false, code: 111, description: 'Reader error', error: 'READER_ERROR', origin: 'connector' });
    const err = await makeEid(makeConnection()).address().catch((e) => e);
    expect('error' in err).toBe(false);
    expect('origin' in err).toBe(false);
  });
});

describe('CertParser - certificates array (additive)', () => {
  it('keeps certificate = first and lists all in certificates', async () => {
    const res: any = await CertParser.processTokenCertificate36({
      success: true,
      data: { certificates: [{ certificate: 'CARD_ROOT', certificateType: 'root' }, { certificate: 'ESIGN_ROOT' }] },
    } as any);
    expect(res.data.certificate).toBe('CARD_ROOT');
    expect(res.data.certificates).toEqual(['CARD_ROOT', 'ESIGN_ROOT']);
  });
});
