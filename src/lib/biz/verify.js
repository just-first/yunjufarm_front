import 'server-only'
import { ExternalApiError, fetchJson, str } from '../external/http.js'
import { formatBizNumber, normalizeBizNumber, toYmd } from './businessNumber.js'

// 판매자 입점 신청 때 사업자를 확인합니다. 키 하나(공공데이터포털 인증키)로 두 기관 API를 씁니다.
//
//   국세청 사업자등록정보 진위확인·상태조회 (data.go.kr 15081808)
//     - status   : 번호만으로 계속·휴업·폐업 여부
//     - validate : 번호 + 개업일자 + 대표자명이 국세청 등록 내용과 맞는지 (상호 등을 "불러오지는" 않음)
//   공정거래위원회 통신판매사업자 등록상세 (data.go.kr 15126315)
//     - 번호로 상호·대표자·통신판매업 신고번호·소재지를 불러와 입점 신청서를 자동으로 채움
//     - 통신판매업 신고를 안 한 사업자(면제 대상 등)는 나오지 않으므로 직접 입력을 열어 둬야 함

const NTS_URL = 'https://api.odcloud.kr/api/nts-businessman/v1'
const FTC_URL = 'https://apis.data.go.kr/1130000/MllBsDtl_3Service/getMllBsInfoDetail_3'

// 공공데이터포털은 인코딩된 키(Encoding)와 원래 키(Decoding)를 둘 다 보여 줍니다.
// URLSearchParams가 한 번 인코딩하므로 원래 키를 써야 하는데, 인코딩된 키를 넣어도 되게 풀어서 씁니다.
function serviceKey() {
  const key = process.env.DATA_GO_KR_SERVICE_KEY?.trim()
  if (!key) {
    throw new ExternalApiError('공공데이터포털', 'DATA_GO_KR_SERVICE_KEY가 없습니다. .env.local에 넣고 서버를 다시 시작하세요.', {
      status: 401,
    })
  }
  return key.includes('%') ? decodeURIComponent(key) : key
}

const withKey = (url, params = {}) => {
  const u = new URL(url)
  u.search = new URLSearchParams({ serviceKey: serviceKey(), ...params }).toString()
  return u
}

// 국세청 API는 실패하면 {code, msg}, 성공하면 {status_code: 'OK', data}를 줍니다.
function ntsData(json) {
  if (json?.status_code !== 'OK') {
    throw new ExternalApiError('국세청', json?.msg ?? json?.status_code ?? '알 수 없는 응답', { code: String(json?.code ?? '') })
  }
  return json.data ?? []
}

/** 국세청 상태조회 응답 한 건 → 화면용 */
function toStatus(row) {
  const code = str(row?.b_stt_cd)
  return {
    bizNumber: formatBizNumber(row?.b_no),
    registered: Boolean(code), // 등록되지 않은 번호는 상태 코드가 비어 있음
    active: code === '01',
    state: str(row?.b_stt) || '국세청에 등록되지 않은 사업자등록번호', // 계속사업자 · 휴업자 · 폐업자
    stateCode: code || null,
    taxType: str(row?.tax_type) || null,
    closedOn: str(row?.end_dt) || null,
  }
}

/**
 * 휴업·폐업 여부만 봅니다. (번호만 있으면 됨)
 * @param {string} bizNumber
 */
export async function checkBizStatus(bizNumber) {
  const json = await fetchJson('국세청', withKey(`${NTS_URL}/status`), {
    method: 'POST',
    body: { b_no: [normalizeBizNumber(bizNumber)] },
  })
  return toStatus(ntsData(json)[0])
}

/**
 * 번호·개업일자·대표자명이 국세청 등록 내용과 맞는지 확인합니다. 입점 신청 제출 때 부릅니다.
 *
 * @param {{bizNumber: string, openDate: string, ceoName: string, shopName?: string}} input
 * @returns {Promise<{valid: boolean, message: string | null, status: ReturnType<typeof toStatus> | null}>}
 */
export async function validateBiz({ bizNumber, openDate, ceoName, shopName }) {
  const json = await fetchJson('국세청', withKey(`${NTS_URL}/validate`), {
    method: 'POST',
    body: {
      businesses: [
        {
          b_no: normalizeBizNumber(bizNumber),
          start_dt: toYmd(openDate),
          p_nm: String(ceoName ?? '').trim(),
          ...(shopName && { b_nm: String(shopName).trim() }),
        },
      ],
    },
  })
  const row = ntsData(json)[0]
  const valid = row?.valid === '01'
  return {
    valid,
    message: valid ? null : str(row?.valid_msg) || '입력한 정보가 국세청 등록 내용과 다릅니다.',
    status: row?.status ? toStatus(row.status) : null,
  }
}

// 공정위 응답은 최상위에 resultCode·items(배열)가 옵니다(2026-11 실제 응답 확인).
// 명세 문서의 items.item 모양과 게이트웨이 형식({response: {header, body}})도 받아 줍니다.
function ftcItems(json) {
  if (json?.OpenAPI_ServiceResponse) {
    const h = json.OpenAPI_ServiceResponse.cmmMsgHeader ?? {}
    throw new ExternalApiError('공정위', h.returnAuthMsg || h.errMsg || '인증 오류', { status: 401, code: h.returnReasonCode })
  }
  const header = json?.response?.header ?? json
  const body = json?.response?.body ?? json
  const code = str(header?.resultCode)
  if (code && code !== '00') throw new ExternalApiError('공정위', str(header?.resultMsg) || `결과 코드 ${code}`, { code })
  const items = body?.items?.item ?? body?.items ?? []
  return Array.isArray(items) ? items : [items]
}

// 같은 번호로 여러 건(폐업 후 재신고 등)이 나오면 영업 중인 것, 그중 최근 신고를 고릅니다.
const isOperating = (item) => /정상|영업/.test(str(item?.operSttusCdNm))

// 공정위 공개 자료는 개인 사업자의 정보를 가려서 줍니다: '010-개인정보', '김**', 'milo**@naver.net', 'NULL', 'N/A'.
// 가린 값으로 신청서를 채우면 판매자가 그대로 제출할 수 있어 비워 둡니다(직접 입력).
const visible = (value) => {
  const s = str(value)
  return !s || s.includes('*') || s.includes('개인정보') || /^(null|n\/a|-)$/i.test(s) ? null : s
}

/**
 * 사업자번호로 통신판매업 신고 정보를 불러옵니다. 없으면 null.
 * @param {string} bizNumber
 */
export async function lookupMailOrder(bizNumber) {
  const json = await fetchJson(
    '공정위',
    withKey(FTC_URL, { pageNo: '1', numOfRows: '10', resultType: 'json', brno: normalizeBizNumber(bizNumber) }),
  )
  const items = ftcItems(json).filter(Boolean)
  if (!items.length) return null

  const [best] = [...items].sort(
    (a, b) => Number(isOperating(b)) - Number(isOperating(a)) || str(b.dclrDate).localeCompare(str(a.dclrDate)),
  )
  return {
    shopName: visible(best.bzmnNm),
    ceoName: visible(best.rprsvNm),
    mailOrderNumber: visible(best.prmmiMnno), // 예: 2025-충남천안-2000
    address: visible(best.lctnRnAddr) || visible(best.rnAddr) || visible(best.lctnAddr), // 공개 자료라 번지·호수는 빠져 있음
    phone: visible(best.telno),
    email: visible(best.rprsvEmladr),
    state: visible(best.operSttusCdNm), // 예: 정상영업 · 폐업처리
    reportedOn: visible(best.dclrDate),
    isCorporation: str(best.corpYnNm) === '법인',
  }
}
