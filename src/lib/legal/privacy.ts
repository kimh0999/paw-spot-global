import { DELETED_RETENTION_DAYS } from "@/lib/channel/constants";
import type { SupportedLocale } from "@/lib/constants";

/**
 * 개인정보 처리방침의 운영자·연락처·시행일. 사이트에 그대로 공개되는 값이라 `NEXT_PUBLIC_`로 둔다.
 * 셋 중 하나라도 비면 처리방침 페이지와 링크를 숨긴다 — 책임자·연락처 없는 방침을 공개하지 않는다.
 * (`NEXT_PUBLIC_` 값은 빌드에 들어간다. 바꾸면 다시 배포해야 한다.)
 */
export interface PrivacyContact {
  operator: string;
  email: string;
  /** `YYYY-MM-DD` */
  effectiveDate: string;
}

export function getPrivacyContact(): PrivacyContact | null {
  const operator = process.env.NEXT_PUBLIC_PRIVACY_OPERATOR?.trim();
  const email = process.env.NEXT_PUBLIC_PRIVACY_EMAIL?.trim();
  const effectiveDate = process.env.NEXT_PUBLIC_PRIVACY_EFFECTIVE_DATE?.trim();
  if (!operator || !email || !effectiveDate || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) return null;
  return { operator, email, effectiveDate };
}

export interface PrivacySection {
  heading: string;
  paragraphs?: string[];
  items?: string[];
}

/**
 * 처리방침 본문. 코드·설정에서 확인한 사실만 적는다(2026-12-13 기준 — 동네 이야기 글·댓글 추가).
 * 모으는 항목·쿠키·위탁처가 바뀌면 이 글도 함께 고친다.
 */
export function privacySections(locale: SupportedLocale, contact: PrivacyContact): PrivacySection[] {
  return locale === "ko" ? koSections(contact) : enSections(contact);
}

function koSections({ operator, email }: PrivacyContact): PrivacySection[] {
  return [
    {
      heading: "1. 처리 목적",
      items: [
        "회원 식별과 로그인 유지(Google 계정으로 로그인)",
        "반려견 정보에 맞춘 장소 안내, 방문 기록·즐겨찾기 저장",
        "이웃 후기 게시와 신고 처리, 장소 정보 수정 제안 접수",
        "동네 이야기(이웃끼리 묻고 알리는 글·댓글) 게시와 신고 처리",
        "서비스 개선을 위한 익명 이용 통계",
      ],
    },
    {
      heading: "2. 처리하는 항목",
      items: [
        "로그인 시(필수): Google 계정의 이메일, 이름, 프로필 사진 주소",
        "직접 입력 시(선택): 반려견 이름·크기·견종·생일·입양일, 방문 기록(장소·날짜·함께 간 반려견), 즐겨찾기, 후기(태그·글·공개 여부)와 닉네임, 동네 이야기 글·댓글(종류·글·연결한 장소·찾는 조건), 신고(이유), 장소 정보 수정 제안, 고른 지역",
        "자동 수집: 익명 이용 기록 — 본 화면의 경로, 검색어(40자까지)와 결과 수, 길찾기·즐겨찾기·방문 기록·후기·동네 이야기 글·댓글 저장 여부, 찾는 조건 카드를 눌렀는지 여부, 로그인 상태였는지 여부. 계정·IP 주소·브라우저 정보와 연결하지 않으며, 무작위로 만든 익명 식별자로만 구분합니다.",
        "현재 위치: 이용자가 허용한 경우 가까운 장소 계산에만 쓰고 저장하지 않습니다.",
      ],
    },
    {
      heading: "3. 보유·이용 기간",
      items: [
        "회원 정보와 이용자가 입력한 정보: 삭제를 요청할 때까지. 요청을 받으면 지체 없이 파기합니다.",
        "이용자가 직접 지운 반려견·방문 기록·후기: 지운 즉시 파기합니다.",
        `이용자가 직접 지운 동네 이야기 글·댓글: 다른 이용자에게는 바로 보이지 않고, 권리 침해 신고나 이용자 간 분쟁에 대응하기 위해 ${DELETED_RETENTION_DAYS}일 동안 보관한 뒤 매일 자동으로 파기합니다. 탈퇴하면 즉시 파기합니다.`,
        "운영자가 숨긴 동네 이야기 글·댓글: 작성자가 지울 때까지 보관합니다. 작성자는 언제든 지울 수 있고, 지우면 위와 같이 처리합니다.",
        "익명 이용 기록: 기록한 날부터 400일",
        "익명 식별자 쿠키: 180일",
      ],
    },
    {
      heading: "4. 제3자 제공",
      paragraphs: [
        "개인정보를 제3자에게 제공하지 않습니다. 이용자가 후기를 '이웃에게 보이기'로 저장하면 닉네임, 함께 간 반려견의 크기, 방문한 달, 태그와 글이 다른 이용자에게 공개됩니다. 이메일·이름·정확한 방문 날짜는 공개하지 않습니다.",
        "동네 이야기에 쓴 글·댓글은 닉네임, 쓴 시각, 글 종류, 연결한 장소, 질문에 붙인 찾는 조건(장소 종류·반려견 크기·실내·이동장)과 함께 누구에게나 공개됩니다(로그인하지 않아도 볼 수 있습니다). 이메일·이름은 공개하지 않습니다.",
      ],
    },
    {
      heading: "5. 처리 위탁과 국외 이전",
      paragraphs: [
        "서비스 운영을 위해 아래 업체의 서비스를 이용합니다. 이용 중 정보가 네트워크를 통해 해당 업체로 전송됩니다.",
      ],
      items: [
        "Supabase Inc.(미국) — 데이터베이스 보관. 저장 위치는 대한민국(서울) 리전입니다. 항목: 2번의 모든 항목. 보유: 3번과 같습니다.",
        "Vercel Inc.(미국) — 웹사이트 호스팅. 접속 시 요청 정보(IP 주소 등)가 처리됩니다. 보유: Vercel의 정책에 따릅니다.",
        "Google LLC(미국) — 로그인 인증. Google 계정 정보는 Google의 개인정보처리방침에 따릅니다.",
        "NAVER Cloud(대한민국) — 지도 표시와 주소의 좌표 변환",
      ],
    },
    {
      heading: "6. 파기 절차와 방법",
      paragraphs: [
        "보유 기간이 끝났거나 삭제 요청을 받은 정보는 데이터베이스에서 지체 없이 삭제하며, 복구할 수 없는 방법으로 파기합니다.",
      ],
    },
    {
      heading: "7. 이용자의 권리와 행사 방법",
      items: [
        "반려견 정보, 방문 기록, 후기, 즐겨찾기, 동네 이야기 글은 화면에서 직접 열람·수정·삭제할 수 있습니다. 동네 이야기 댓글과 운영자가 숨긴 글은 직접 삭제할 수 있습니다.",
        `회원 정보의 열람·정정·삭제(탈퇴)·처리 정지는 ${email}로 요청해 주세요. 본인 확인 후 지체 없이 처리합니다.`,
      ],
    },
    {
      heading: "8. 쿠키 등 자동 수집 장치",
      items: [
        "로그인 유지 쿠키(로그인한 경우)",
        "언어(NEXT_LOCALE)와 고른 지역(ps_region) 쿠키",
        "익명 식별자(ps_aid) 쿠키 — 익명 이용 통계에만 씁니다.",
        "브라우저 설정에서 쿠키 저장을 거부할 수 있습니다. 거부하면 로그인 유지 등 일부 기능을 쓸 수 없습니다. 브라우저가 추적 거부(Do Not Track 또는 Global Privacy Control) 신호를 보내면 익명 이용 기록을 남기지 않습니다.",
      ],
    },
    {
      heading: "9. 안전성 확보 조치",
      items: [
        "모든 통신을 HTTPS로 암호화합니다.",
        "데이터베이스 접근을 서비스 서버로 제한하고, 관리자 기능은 관리자 권한이 있는 계정만 쓸 수 있습니다.",
        "관리자 화면에서도 후기·동네 이야기 작성자의 이메일과 지운 글의 본문을 보여 주지 않습니다.",
      ],
    },
    {
      heading: "10. 만 14세 미만 아동",
      paragraphs: [
        "만 14세 미만 아동을 이용 대상으로 하지 않습니다. 만 14세 미만 아동의 정보가 수집된 것을 알게 되면 지체 없이 삭제합니다.",
      ],
    },
    {
      heading: "11. 개인정보 보호책임자",
      items: [`책임자: ${operator}`, `연락처: ${email}`],
    },
    {
      heading: "12. 권익 침해 구제",
      paragraphs: ["개인정보 침해에 대한 신고나 상담이 필요하면 아래 기관에 문의할 수 있습니다."],
      items: [
        "개인정보침해신고센터: (국번 없이) 118, privacy.kisa.or.kr",
        "개인정보분쟁조정위원회: 1833-6972, www.kopico.go.kr",
        "대검찰청: (국번 없이) 1301, www.spo.go.kr",
        "경찰청: (국번 없이) 182, ecrm.police.go.kr",
      ],
    },
  ];
}

function enSections({ operator, email }: PrivacyContact): PrivacySection[] {
  return [
    {
      heading: "1. Why we process data",
      items: [
        "To identify members and keep you signed in (Sign in with Google)",
        "To show places that fit your dog and to save your visit records and favorites",
        "To publish neighbor reviews, handle reports, and receive place edit suggestions",
        "To publish Neighborhood talk posts and comments (questions and tips between neighbors) and handle reports",
        "To produce anonymous usage statistics that help us improve the service",
      ],
    },
    {
      heading: "2. What we collect",
      items: [
        "When you sign in (required): your Google account email, name, and profile image URL",
        "When you enter it (optional): your dog's name, size, breed, birth date and adoption date; visit records (place, date, dogs); favorites; reviews (tags, text, visibility) and nickname; Neighborhood talk posts and comments (type, text, linked place, search conditions); reports (reason); place edit suggestions; your chosen region",
        "Collected automatically: anonymous usage records — the page path, search terms (up to 40 characters) and result counts, whether you used directions, favorites, visit records, reviews or Neighborhood talk posts and comments, whether you clicked a search-condition card, and whether you were signed in. These are not linked to your account, IP address or browser details; only a random anonymous identifier is used.",
        "Current location: if you allow it, we use it only to find nearby places and do not store it.",
      ],
    },
    {
      heading: "3. How long we keep it",
      items: [
        "Account data and what you entered: until you ask us to delete it. We delete it without delay once asked.",
        "Dogs, visit records and reviews you delete yourself: deleted immediately.",
        `Neighborhood talk posts and comments you delete yourself: hidden from others right away, kept for ${DELETED_RETENTION_DAYS} days so we can respond to rights-infringement reports or disputes between users, then deleted automatically each day. If you close your account, they are deleted immediately.`,
        "Neighborhood talk posts and comments hidden by our staff: kept until the author deletes them. Authors can delete them at any time, and they are then handled as above.",
        "Anonymous usage records: 400 days from the day they are recorded",
        "Anonymous identifier cookie: 180 days",
      ],
    },
    {
      heading: "4. Sharing with third parties",
      paragraphs: [
        "We do not provide your personal data to third parties. If you save a review as 'Show to neighbors', your nickname, your dogs' sizes, the month of the visit, and the tags and text are visible to other users. Your email, name and exact visit date are never shown.",
        "Neighborhood talk posts and comments are visible to anyone, including people who are not signed in, with your nickname, the time posted, the post type, any linked place, and any search conditions attached to a question (place type, dog size, indoor, carrier). Your email and name are never shown.",
      ],
    },
    {
      heading: "5. Service providers and international transfer",
      paragraphs: ["We use the following providers to run the service. Data is sent to them over the network while you use it."],
      items: [
        "Supabase Inc. (USA) — database. Data is stored in the Seoul (Republic of Korea) region. Items: everything in section 2. Retention: as in section 3.",
        "Vercel Inc. (USA) — website hosting. Request data such as IP addresses is processed when you visit. Retention: per Vercel's policy.",
        "Google LLC (USA) — sign-in. Your Google account is governed by Google's privacy policy.",
        "NAVER Cloud (Republic of Korea) — maps and converting addresses to coordinates",
      ],
    },
    {
      heading: "6. How we delete data",
      paragraphs: [
        "When the retention period ends or we receive a deletion request, we delete the data from our database without delay in a way that cannot be restored.",
      ],
    },
    {
      heading: "7. Your rights",
      items: [
        "You can view, edit and delete your dogs, visit records, reviews, favorites and Neighborhood talk posts in the app. You can delete your Neighborhood talk comments and any of your posts hidden by our staff.",
        `To access, correct, delete (close your account) or restrict processing of your account data, email ${email}. We will act without delay after confirming it is you.`,
      ],
    },
    {
      heading: "8. Cookies",
      items: [
        "A sign-in session cookie (when you are signed in)",
        "Language (NEXT_LOCALE) and chosen region (ps_region) cookies",
        "An anonymous identifier (ps_aid) cookie, used only for anonymous usage statistics",
        "You can block cookies in your browser settings; some features such as staying signed in will then not work. If your browser sends a Do Not Track or Global Privacy Control signal, we do not record anonymous usage.",
      ],
    },
    {
      heading: "9. Security",
      items: [
        "All traffic is encrypted with HTTPS.",
        "Database access is limited to our service servers, and admin features are available only to admin accounts.",
        "Even in admin screens, the emails of review and Neighborhood talk authors and the text of deleted posts are not shown.",
      ],
    },
    {
      heading: "10. Children under 14",
      paragraphs: [
        "The service is not intended for children under 14. If we learn that we have collected data from a child under 14, we will delete it without delay.",
      ],
    },
    {
      heading: "11. Privacy officer",
      items: [`Officer: ${operator}`, `Contact: ${email}`],
    },
    {
      heading: "12. Getting help",
      paragraphs: ["For reports or advice about privacy violations, you can contact (in Korean):"],
      items: [
        "Personal Information Infringement Report Center: 118, privacy.kisa.or.kr",
        "Personal Information Dispute Mediation Committee: 1833-6972, www.kopico.go.kr",
        "Supreme Prosecutors' Office: 1301, www.spo.go.kr",
        "Korean National Police Agency: 182, ecrm.police.go.kr",
      ],
    },
  ];
}
