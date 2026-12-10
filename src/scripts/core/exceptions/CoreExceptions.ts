import {ObjectUtil} from '../../util/ObjectUtil';
import type {T1CClient} from "../T1CSdk";
/**
 * Generic T1CLib exception
 */
export class T1CLibException {
  /**
   * @param code        connector or SDK error code
   * @param description human readable description
   * @param client      client instance (initialisation errors only)
   * @param error       OPTIONAL (connector 4.0.0+, BOSA errors only): stable error name, e.g. 'BOSA_CERT_REQUIRED'
   * @param origin      OPTIONAL (connector 4.0.0+, BOSA errors only): where the problem is:
   *                    'connector' | 'bosa' | 'bosa_backend' | 'card' | 'user'
   */
  constructor(public code: string, public description: string, public client?: T1CClient, public error?: string, public origin?: string) {
    // remove null and undefined fields during construction
    ObjectUtil.removeNullAndUndefinedFields(this);
  }
}
