'use client';

import { useState, Fragment, type ReactNode } from 'react';
import Link from 'next/link';
import { Phone, MapPin, Check, Home, Ruler, Tag, CalendarCheck, Settings2, Car, Bath, Receipt, FileCheck } from 'lucide-react';
import OfficetelInquiryForm from './OfficetelInquiryForm';
import RevealObserver from './RevealObserver';
import MobileInquiryBar from './MobileInquiryBar';
import CountUpValue from './CountUpValue';
import PhotoLightbox, { type LightboxState } from './PhotoLightbox';
import { photoTagLabel, parsePhotoCaption } from '@/lib/precentOfficetelTags';
import {
  splitLines, parseOverviewRows, parseFaq, parseStats, parseTargetItems, classifyLocationLine,
  parseFloorplanCaption, parseAreaRows,
  type OverviewRow,
} from './officetelParsers';
import {
  BenefitIllustration, FaqIllustration,
  TransportScene, InfraScene, EducationScene, LivingScene, TARGET_ICONS,
  ITEM_ICON_MAP, matchItemIcon, LOCATION_ICON_MAP, matchLocationIcon,
} from './Illustrations';
import styles from './officetel.module.css';

// select('*')로 읽으므로(아래 "SQL 실행 전에도 정상 동작" 참고) 모든 필드를 optional로 둔다 —
// DB에 아직 없는 컬럼은 그냥 undefined로 들어오고, 그 경우 해당 섹션만 조용히 숨겨진다(에러 없음).
export type OfficetelPageData = {
  title?: string | null;
  summary_text?: string | null;
  unit_type?: string | null;
  price_text?: string | null;
  area_text?: string | null;
  rooms_text?: string | null;
  move_in_text?: string | null;
  options_text?: string | null;
  parking_text?: string | null;
  maintenance_fee_text?: string | null;
  approval_date_text?: string | null;
  guarantee_title?: string | null;
  guarantee_detail?: string | null;
  location_text?: string | null;
  building_text?: string | null;
  target_text?: string | null;
  intro_text?: string | null;
  complex_text?: string | null;
  items_text?: string | null;
  faq_text?: string | null;
  stats_text?: string | null;
  floorplan_area_text?: string | null;
};

export type OfficetelPhoto = { id: string; url: string; sort_order: number; tag?: string | null; caption?: string | null };

// "프리센트" 글자만 상가 페이지처럼 주황으로 강조(렌더링에서만 span으로 감싸고, title 데이터
// 자체는 바꾸지 않음 — 메타데이터/JSON-LD/관리자 화면은 그대로 원본 문자열을 씀).
function highlightPrecent(line: string): ReactNode {
  const idx = line.indexOf('프리센트');
  if (idx === -1) return line;
  return (
    <>
      {line.slice(0, idx)}
      <span className={styles.heroHighlight}>프리센트</span>
      {line.slice(idx + 4)}
    </>
  );
}

// 히어로 제목 줄바꿈 — title 데이터 자체(메타데이터/JSON-LD/관리자 화면에 쓰이는 원본 문자열)는
// 건드리지 않고, 이 h1 렌더링에서만 줄을 나눈다. "\n"이 있으면 그 자리에서, 없으면 "오피스텔" 단어
// 바로 앞 공백에서 한 번만 나누고, 그 단어가 없으면 원래 문자열 그대로(자연 줄바꿈에 맡김).
function renderHeroTitle(title: string): ReactNode {
  let lines: string[];
  if (title.includes('\n')) {
    lines = title.split('\n');
  } else {
    const idx = title.indexOf('오피스텔');
    lines = idx > 0 && title[idx - 1] === ' ' ? [title.slice(0, idx - 1), title.slice(idx)] : [title];
  }
  return lines.map((line, i) => (
    <Fragment key={i}>
      {highlightPrecent(line)}
      {i < lines.length - 1 && <br />}
    </Fragment>
  ));
}

function SectionHead({ eyebrow, title, sub, icon }: { eyebrow: string; title: string; sub?: string; icon?: React.ReactNode }) {
  return (
    <div className={styles.sectionHead} data-reveal>
      {icon && <span className={styles.sectionHeadIcon}>{icon}</span>}
      <span className={styles.eyebrow}>{eyebrow}</span>
      <h2 className={styles.sectionTitle}>{title}</h2>
      <span className={styles.titleBar} />
      {sub && <p className={styles.sectionSub}>{sub}</p>}
    </div>
  );
}

// 입지·주거 환경 4개 카드 — "이미지 영역 + 글 영역" 2단 구조. 이미지 영역(사진 또는 일러스트
// 장면)은 항상 꽉 차게 선명히 보이고(불투명 판 없음), 하단 약 35%에만 옅은 그라데이션을 깔아
// 영문 소제목·한글 제목만 그 위에 얹는다. 설명 목록은 이미지 아래 별도 글 영역(카드 배경색)에
// 둬서 이미지를 가리지 않는다. 사진일 때만 클릭 시 라이트박스(일러스트는 클릭 비활성).
// 캡션에 "이미지컷"이 포함되면 문구는 지우고 작은 배지로만 표시(모자이크/라이트박스와 같은 규칙).
function PhotoCard({
  eyebrow, title, photo, tagValue, illustration, lines, useCheckIcon, onOpen,
}: {
  eyebrow: string;
  title: string;
  photo?: OfficetelPhoto;
  tagValue: string;
  illustration: React.ReactNode;
  lines: string[];
  useCheckIcon?: boolean;
  onOpen: (photo: OfficetelPhoto) => void;
}) {
  const parsed = photo ? parsePhotoCaption(photo.caption) : null;
  const isRealPhoto = !!(photo && parsed);
  const ImageWrapper: any = isRealPhoto ? 'button' : 'div';

  return (
    <div className={styles.photoCard} data-reveal-card>
      <ImageWrapper
        type={isRealPhoto ? 'button' : undefined}
        className={styles.photoCardImageWrap}
        onClick={isRealPhoto ? () => onOpen(photo as OfficetelPhoto) : undefined}
        aria-label={isRealPhoto ? '사진 확대' : undefined}
      >
        {isRealPhoto ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={(photo as OfficetelPhoto).url}
              alt={parsed!.text || `프리센트 오피스텔 ${photoTagLabel(tagValue)}`}
              loading="lazy"
              className={styles.photoCardImg}
            />
            {parsed!.isImageCut && <span className={styles.imageCutBadge}>이미지컷</span>}
          </>
        ) : (
          <div className={styles.photoCardIllu}>{illustration}</div>
        )}
        <div className={styles.photoCardImageOverlay} />
        <div className={styles.photoCardImageCaption}>
          <span className={styles.photoCardEyebrow}>{eyebrow}</span>
          <h3 className={styles.photoCardTitle}>{title}</h3>
        </div>
      </ImageWrapper>
      <div className={styles.photoCardBody}>
        <ul className={styles.photoCardList}>
          {lines.map((line, i) => {
            const Icon = useCheckIcon ? null : LOCATION_ICON_MAP[matchLocationIcon(line)];
            return (
              <li key={i} className={styles.photoCardItem}>
                <span className={styles.photoCardIcon}>
                  {Icon ? <Icon /> : <Check size={16} color="#8A5F1B" strokeWidth={2.6} />}
                </span>
                <span className={i === 0 ? styles.photoCardItemStrong : undefined}>{line}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

// 단지 개요 — exterior 사진이 있으면 [왼쪽 사진 55% | 오른쪽 표 45%] 2열로, 표를 사진 위에
// 얹지 않고 별도 열에 둔다(사진은 표 열 높이에 맞춰 늘어남, 최소 460px). 사진이 없으면 표만
// 가운데 넓게 보여준다.
function ComplexBanner({
  photo, tagValue, overviewRows, onOpen,
}: {
  photo?: OfficetelPhoto;
  tagValue: string;
  overviewRows: OverviewRow[];
  onOpen: (photo: OfficetelPhoto) => void;
}) {
  const parsed = photo ? parsePhotoCaption(photo.caption) : null;
  const table = (
    <div className={styles.overviewTable}>
      {overviewRows.map((row, i) => (
        <div key={i} className={`${styles.overviewRow}${row.label ? '' : ` ${styles.full}`}`}>
          {row.label && <div className={styles.overviewLabel}>{row.label}</div>}
          <div className={styles.overviewValue}>{row.value}</div>
        </div>
      ))}
    </div>
  );

  if (!photo || !parsed) {
    return <div className={styles.complexTableOnly} data-reveal>{table}</div>;
  }

  return (
    <div className={styles.complexGrid} data-reveal>
      <button type="button" className={styles.complexPhotoWrap} onClick={() => onOpen(photo)} aria-label="사진 확대">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.url}
          alt={parsed.text || `프리센트 오피스텔 ${photoTagLabel(tagValue)}`}
          loading="lazy"
          className={styles.complexPhotoImg}
        />
        {parsed.isImageCut && <span className={styles.imageCutBadge}>이미지컷</span>}
      </button>
      {table}
    </div>
  );
}

const INFO_ICON: Record<string, typeof Home> = {
  unit_type: Home,
  area_text: Ruler,
  price_text: Tag,
  move_in_text: CalendarCheck,
  options_text: Settings2,
  parking_text: Car,
  rooms_text: Bath,
  maintenance_fee_text: Receipt,
  approval_date_text: FileCheck,
};

export default function OfficetelLanding({ data, photos }: { data: OfficetelPageData; photos: OfficetelPhoto[] }) {
  const [lightbox, setLightbox] = useState<LightboxState>(null);
  const openLightbox = (list: OfficetelPhoto[], index: number) => setLightbox({ photos: list, index });

  const heroPhoto = photos[0] ?? null;
  const heroBadges = [data.price_text, data.guarantee_title].filter(Boolean) as string[];

  const infoItems = ([
    data.unit_type && { key: 'unit_type', label: '타입', value: data.unit_type },
    data.area_text && { key: 'area_text', label: '전용면적', value: data.area_text },
    data.price_text && { key: 'price_text', label: '분양가', value: data.price_text },
    data.move_in_text && { key: 'move_in_text', label: '입주 가능일', value: data.move_in_text },
    data.options_text && { key: 'options_text', label: '옵션', value: data.options_text },
    data.parking_text && { key: 'parking_text', label: '주차', value: data.parking_text },
    data.rooms_text && { key: 'rooms_text', label: '방·욕실', value: data.rooms_text },
    data.maintenance_fee_text && { key: 'maintenance_fee_text', label: '관리비', value: data.maintenance_fee_text },
    data.approval_date_text && { key: 'approval_date_text', label: '사용승인일', value: data.approval_date_text },
  ].filter(Boolean)) as { key: string; label: string; value: string }[];

  const overviewRows = parseOverviewRows(data.complex_text);
  const itemLines = splitLines(data.items_text);
  const locationLines = splitLines(data.location_text);
  const buildingLines = splitLines(data.building_text);
  const targetItems = parseTargetItems(data.target_text);
  const faqItems = parseFaq(data.faq_text);
  const statsItems = parseStats(data.stats_text);

  const transportLines = locationLines.filter(l => classifyLocationLine(l) === 'transport');
  const schoolLines = locationLines.filter(l => classifyLocationLine(l) === 'school');
  const infraLines = locationLines.filter(l => classifyLocationLine(l) === 'infra');
  const photoCardCount = [transportLines.length > 0, infraLines.length > 0, schoolLines.length > 0, buildingLines.length > 0].filter(Boolean).length;

  // 각 카드/배너에 쓰는 태그별 첫 사진 — 카드에 실제로 쓰인 사진은 모자이크에서 제외해 중복 노출을 막는다.
  // (같은 태그 사진이 2장 이상이면 첫 사진만 카드에 쓰고 나머지는 모자이크에 그대로 남는다)
  const firstByTag = (tag: string) => photos.find(p => p.tag === tag);
  const exteriorPhoto = firstByTag('exterior');
  const viewPhoto = firstByTag('view');
  const transportPhoto = firstByTag('transport');
  const infraPhoto = firstByTag('infra') ?? firstByTag('around');
  const schoolPhoto = firstByTag('school');

  const usedPhotoIds = new Set(
    [exteriorPhoto, viewPhoto, transportPhoto, infraPhoto, schoolPhoto].filter((p): p is OfficetelPhoto => !!p).map(p => p.id)
  );
  const floorplanPhotos = photos.filter(p => p.tag === 'floorplan');
  // 분양 중 타입 먼저, 분양 완료 타입은 뒤 — 같은 그룹 안에서는 원래(업로드) 순서 그대로 둔다.
  const floorplanActive = floorplanPhotos.filter(p => !parseFloorplanCaption(p.caption).isSoldOut);
  const floorplanSoldOut = floorplanPhotos.filter(p => parseFloorplanCaption(p.caption).isSoldOut);
  const floorplanOrdered = [...floorplanActive, ...floorplanSoldOut];
  const areaRows = parseAreaRows(data.floorplan_area_text);
  const mosaicPhotos = photos.filter(p => p.tag !== 'floorplan' && !usedPhotoIds.has(p.id));

  const title = data.title ?? '프리센트 오피스텔 특별분양';
  const rootId = 'of-landing-root';

  const mosaicVisible = mosaicPhotos.length >= 5 ? mosaicPhotos.slice(0, 5) : mosaicPhotos;
  const mosaicMoreCount = mosaicPhotos.length > 5 ? mosaicPhotos.length - 5 : 0;

  return (
    <main id={rootId} className={styles.root}>
      <RevealObserver rootId={rootId} />

      {/* ── 히어로 (레이아웃 그대로, 새 다크 톤에 어울리게 배지/버튼 색만 조정) ── */}
      <section className={styles.heroSection}>
        <div className={styles.heroSplit}>
          <div className={styles.heroLeft}>
            <div className={styles.heroBadge}>BORAMAE · OFFICETEL · 특별분양</div>
            <h1 className={styles.heroTitle}>{renderHeroTitle(title)}</h1>
            {data.summary_text && (
              <p className={styles.heroSummary}>{data.summary_text}</p>
            )}
            {heroBadges.length > 0 && (
              <div className={styles.heroSpecRow}>
                {heroBadges.map(b => <span key={b} className={styles.heroChip}>{b}</span>)}
              </div>
            )}
            <div className={styles.ctaGroup} style={{ marginTop: '28px' }}>
              <a href="tel:01086808151" className={styles.ctaBtn}>
                <Phone size={16} strokeWidth={2} />
                전화 상담
              </a>
              <a href="#officetel-inquiry" className={styles.ctaOutline}>
                문의하기
              </a>
            </div>
          </div>
          {heroPhoto && (
            <div className={styles.heroRight}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={heroPhoto.url} alt={title} loading="eager" />
              <div className={styles.heroOverlay} />
            </div>
          )}
        </div>
      </section>

      {/* ── 숫자 띠 ── */}
      {statsItems.length > 0 && (
        <section className={styles.statsBand} data-reveal>
          <div className={styles.wrap}>
            <div className={styles.statsGrid}>
              {statsItems.map((s, i) => (
                <div key={i} className={styles.statItem}>
                  <div className={styles.statValue}><CountUpValue value={s.value} /></div>
                  {s.label && <div className={styles.statLabel}>{s.label}</div>}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── 핵심 정보 (compact: 아이콘 왼쪽, 라벨/값 오른쪽) ── */}
      {infoItems.length > 0 && (
        <section className={styles.sectionLight}>
          <div className={styles.wrap}>
            <SectionHead eyebrow="Overview" title="핵심 정보" />
            <div className={styles.infoGrid}>
              {infoItems.map(item => {
                const Icon = INFO_ICON[item.key] ?? Home;
                return (
                  <div key={item.key} className={styles.infoCard} data-reveal-card>
                    <div className={styles.infoIconWrap}>
                      <Icon size={20} color="#8A5F1B" strokeWidth={1.8} />
                    </div>
                    <div className={styles.infoTextWrap}>
                      <div className={styles.infoLabel}>{item.label}</div>
                      <div className={styles.infoValue}>{item.value}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ── 평면도: 분양 중 타입(넓은 열) + 분양 완료 타입(좁은 열, 흑백+도장) ── */}
      {floorplanPhotos.length > 0 && (
        <section className={styles.sectionLight}>
          <div className={`${styles.wrap} ${styles.wrapNarrow}`}>
            <SectionHead eyebrow="Floor Plan" title="평면도" />
            <div className={styles.floorplanGrid} data-has-sold-out={floorplanSoldOut.length > 0 ? 'true' : 'false'} data-reveal>
              <div className={styles.floorplanColActive}>
                {floorplanActive.map((p, i) => {
                  const { text: cleanCaption, isImageCut } = parseFloorplanCaption(p.caption);
                  const label = cleanCaption || '평면도';
                  return (
                    <div key={p.id} className={styles.floorplanCard}>
                      <button
                        type="button"
                        className={styles.floorplanImgWrap}
                        onClick={() => openLightbox(floorplanOrdered, floorplanOrdered.indexOf(p))}
                        aria-label={`${label} 평면도 확대`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt={label} loading="lazy" className={styles.floorplanImg} />
                        {isImageCut && <span className={styles.imageCutBadge}>이미지컷</span>}
                      </button>
                      <div className={styles.floorplanCardFooter}>
                        <span className={styles.floorplanMeta}>{label}</span>
                      </div>
                      {i === 0 && areaRows.length > 0 && (
                        <table className={styles.floorplanAreaTable}>
                          <caption className={styles.srOnly}>{label} 면적 구성</caption>
                          <tbody>
                            {areaRows.map(row => (
                              <tr key={row.label}>
                                <th scope="row">{row.label}</th>
                                <td>{row.value}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  );
                })}
              </div>
              {floorplanSoldOut.length > 0 && (
                <div className={styles.floorplanColSoldOut}>
                  {floorplanSoldOut.map(p => {
                    const { text: cleanCaption, isImageCut } = parseFloorplanCaption(p.caption);
                    const label = cleanCaption || '평면도';
                    return (
                      <div key={p.id} className={styles.floorplanCard} data-sold-out>
                        <span className={styles.srOnly}>분양 완료</span>
                        <button
                          type="button"
                          className={styles.floorplanImgWrap}
                          onClick={() => openLightbox(floorplanOrdered, floorplanOrdered.indexOf(p))}
                          aria-label={`${label} 평면도 확대`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt={label} loading="lazy" className={`${styles.floorplanImg} ${styles.floorplanImgSoldOut}`} />
                          <span className={styles.floorplanStamp} aria-hidden="true">분양 완료</span>
                          {isImageCut && <span className={styles.imageCutBadge}>이미지컷</span>}
                        </button>
                        <div className={styles.floorplanCardFooter}>
                          <span className={styles.floorplanMeta}>{label}</span>
                          <span className={styles.floorplanSoldOutBadge}>분양 완료</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <p className={styles.floorplanNote}>※ 평면도는 소비자의 이해를 돕기 위한 것으로 실제와 차이가 있을 수 있습니다.</p>
          </div>
        </section>
      )}

      {/* ── 사진 모자이크 갤러리 ── */}
      {mosaicPhotos.length > 0 && (
        <section className={styles.sectionAlt}>
          <div className={styles.wrap}>
            <SectionHead eyebrow="Gallery" title="사진으로 미리 보기" />
            <div className={mosaicPhotos.length >= 5 ? styles.mosaicFull : styles.mosaicSimple}>
              {mosaicVisible.map((p, i) => {
                const isBig = mosaicPhotos.length >= 5 && i === 0;
                const isOverlay = mosaicMoreCount > 0 && i === mosaicVisible.length - 1;
                const { text: cleanCaption, isImageCut } = parsePhotoCaption(p.caption);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`${styles.mosaicTile} ${isBig ? styles.mosaicBig : ''}`}
                    data-reveal-card
                    onClick={() => openLightbox(mosaicPhotos, i)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.url}
                      alt={cleanCaption || `프리센트 오피스텔 ${photoTagLabel(p.tag)}`}
                      loading="lazy"
                      className={styles.mosaicImg}
                    />
                    {!isOverlay && cleanCaption && <span className={styles.mosaicCaption}>{cleanCaption}</span>}
                    {isImageCut && !isOverlay && <span className={styles.imageCutBadge}>이미지컷</span>}
                    {isOverlay && (
                      <span className={styles.mosaicMore}>+{mosaicMoreCount}장 더보기</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ── 특별 혜택(수익보장) ── */}
      {data.guarantee_title && (
        <section className={styles.sectionLight}>
          <div className={`${styles.wrap} ${styles.wrapNarrow}`}>
            <SectionHead eyebrow="Benefit" title="특별 혜택" />
            <div className={styles.benefitGrid} data-reveal>
              <div className={styles.benefitIlluWrap}>
                <BenefitIllustration />
              </div>
              <div className={styles.benefitCard}>
                <h3 className={styles.benefitTitle}>{data.guarantee_title}</h3>
                <p className={styles.benefitBody}>
                  {data.guarantee_detail || '보장 금액 및 세부 조건은 문의 시 안내드립니다.'}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── 단지 개요: 풀폭 배너(사진 있으면) + 개요 표 ── */}
      {overviewRows.length > 0 && (
        <section className={styles.sectionAlt}>
          <div className={styles.wrap}>
            <SectionHead eyebrow="Complex" title="단지 개요" />
            <ComplexBanner photo={exteriorPhoto} tagValue="exterior" overviewRows={overviewRows} onOpen={p => openLightbox([p], 0)} />
          </div>
        </section>
      )}

      {/* ── 기본 제공 품목 ── */}
      {itemLines.length > 0 && (
        <section className={styles.sectionLight}>
          <div className={`${styles.wrap} ${styles.wrapNarrow}`}>
            <SectionHead eyebrow="Items" title="기본 제공 품목" />
            <div className={styles.itemsGrid}>
              {itemLines.map((line, i) => {
                const Icon = ITEM_ICON_MAP[matchItemIcon(line)];
                return (
                  <div key={i} className={styles.itemCard} data-reveal-card>
                    <span className={styles.itemCardIconWrap}><Icon /></span>
                    <span className={styles.itemCardText}>{line}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ── 입지·주거 환경: 교통/생활 인프라/교육/건물·주거 특징 카드 4개(사진 전체 채움) ── */}
      {(transportLines.length > 0 || infraLines.length > 0 || schoolLines.length > 0 || buildingLines.length > 0) && (
        <section className={styles.sectionAlt}>
          <div className={`${styles.wrap} ${styles.wrapWide}`}>
            <SectionHead eyebrow="Location & Living" title="입지·주거 환경" />
            <div className={styles.photoCardGrid} data-count={photoCardCount}>
              {transportLines.length > 0 && (
                <PhotoCard
                  eyebrow="Fast Traffic"
                  title="교통"
                  photo={transportPhoto}
                  tagValue="transport"
                  illustration={<TransportScene />}
                  lines={transportLines}
                  onOpen={p => openLightbox([p], 0)}
                />
              )}
              {infraLines.length > 0 && (
                <PhotoCard
                  eyebrow="Daily Infra"
                  title="생활 인프라"
                  photo={infraPhoto}
                  tagValue="infra"
                  illustration={<InfraScene />}
                  lines={infraLines}
                  onOpen={p => openLightbox([p], 0)}
                />
              )}
              {schoolLines.length > 0 && (
                <PhotoCard
                  eyebrow="Education"
                  title="교육"
                  photo={schoolPhoto}
                  tagValue="school"
                  illustration={<EducationScene />}
                  lines={schoolLines}
                  onOpen={p => openLightbox([p], 0)}
                />
              )}
              {buildingLines.length > 0 && (
                <PhotoCard
                  eyebrow="Living"
                  title="건물·주거 특징"
                  photo={viewPhoto}
                  tagValue="view"
                  illustration={<LivingScene />}
                  lines={buildingLines}
                  useCheckIcon
                  onOpen={p => openLightbox([p], 0)}
                />
              )}
            </div>
            <p className={styles.sectionNote}>
              ※ 상기 이미지는 소비자의 이해를 돕기 위한 것으로 실제와 차이가 있을 수 있습니다.
            </p>
          </div>
        </section>
      )}

      {/* ── 이런 분께 추천합니다 — 큰 카드 그리드 ── */}
      {targetItems.length > 0 && (
        <section className={styles.sectionLight}>
          <div className={styles.wrap}>
            <SectionHead eyebrow="For You" title="이런 분께 추천합니다" />
            <div className={styles.targetGrid} data-count={targetItems.length}>
              {targetItems.map((item, i) => {
                const Icon = TARGET_ICONS[i % TARGET_ICONS.length];
                return (
                  <div key={i} className={styles.targetCard} data-reveal-card>
                    <span className={styles.targetCardIcon}><Icon /></span>
                    <h3 className={styles.targetCardTitle}>{item.title}</h3>
                    {item.desc && <p className={styles.targetCardDesc}>{item.desc}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ── 자주 묻는 질문 ──
          <details>/<summary> 네이티브 방식 사용 — 접힌 상태에서도 질문/답 전체가 서버 HTML에 포함됨
          (클라이언트에서만 그리는 아코디언 아님). 등장 효과는 목록 전체에 한 번만(개별 질문엔 안 걺). */}
      {faqItems.length > 0 && (
        <section className={styles.sectionAlt}>
          <div className={`${styles.wrap} ${styles.wrapNarrow}`}>
            <SectionHead eyebrow="Faq" title="자주 묻는 질문" icon={<FaqIllustration />} />
            <div data-reveal>
              {faqItems.map((item, i) => (
                <details key={i} className={styles.faqItem}>
                  <summary className={styles.faqQ}>
                    <span className={styles.faqBadge}>Q</span>
                    <span className={styles.faqQText}>{item.question}</span>
                    <span className={styles.faqToggle}>+</span>
                  </summary>
                  <div className={styles.faqA}>{item.answer}</div>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── 추가 소개 ── */}
      {data.intro_text && (
        <section className={styles.sectionLight}>
          <div className={`${styles.wrap} ${styles.wrapNarrow}`}>
            <p className={styles.introText} data-reveal>{data.intro_text}</p>
          </div>
        </section>
      )}

      {/* ── 상가 임대 교차 배너 ── */}
      <section className={styles.crossBannerSection}>
        <div className={styles.wrap}>
          <Link href="/properties/boramae-precent" className={styles.crossBanner}>
            <div className={styles.crossBannerText}>
              <span className={styles.crossBannerLabel}>Retail</span>
              <p className={styles.crossBannerTitle}>같은 건물 상가 임대도 진행 중</p>
              <p className={styles.crossBannerDesc}>병원·클리닉·학원·F&amp;B·오피스 입점 문의 — B1~3F 전층 상업시설</p>
            </div>
            <span className={styles.crossBannerCta}>프리센트 상가 임대 보기 →</span>
          </Link>
        </div>
      </section>

      {/* ── 문의 섹션 ── */}
      <section id="officetel-inquiry" className={styles.sectionAlt}>
        <div className={styles.wrap}>
          <div className={styles.inquiryGrid}>
            <div data-reveal>
              <span className={styles.eyebrow}>Contact</span>
              <h2 className={styles.inquiryHeading}>
                분양 문의 &amp;<br />
                <span className={styles.inquiryGold}>조건 상담</span>
              </h2>
              <p className={styles.inquiryLead}>
                분양가·수익보장 조건 등 자세한 사항은 직접 문의 주시면 개별 안내드립니다.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <a href="tel:01086808151" className={styles.contactRow} style={{ textDecoration: 'none' }}>
                  <div className={styles.contactIconWrap}>
                    <Phone size={20} color="#fff" strokeWidth={2} />
                  </div>
                  <div>
                    <div className={styles.contactLabel}>전화 상담</div>
                    <div className={styles.contactValue}>010-8680-8151</div>
                  </div>
                </a>
                <div className={styles.contactRow}>
                  <div className={styles.contactIconWrapSoft}>
                    <MapPin size={20} color="#888" strokeWidth={1.8} />
                  </div>
                  <div>
                    <div className={styles.contactLabel}>중개사무소</div>
                    <div className={styles.contactValueSoft}>헤르만공인중개사사무소</div>
                  </div>
                </div>
              </div>
            </div>
            <div className={styles.inquiryCard} data-reveal>
              <h3 className={styles.inquiryCardTitle}>분양 문의 접수</h3>
              <OfficetelInquiryForm />
            </div>
          </div>
        </div>
      </section>

      {/* ── 하단 CTA 띠 (상가 페이지 하단 CTA와 동일 구조) ── */}
      <section className={styles.ctaBand}>
        <div className={styles.ctaBandInner}>
          <p className={styles.ctaBandEyebrow}>보라매역 더블역세권</p>
          <p className={styles.ctaBandTitle}>프리센트 오피스텔 특별분양,</p>
          <p className={styles.ctaBandTitleGold}>헤르만부동산에 문의하세요</p>
          <div className={`${styles.ctaGroup} ${styles.ctaBandBtns}`}>
            <a href="tel:01086808151" className={styles.ctaBtn} style={{ fontSize: '16px', padding: '16px 36px' }}>
              <Phone size={16} strokeWidth={2} />
              지금 전화하기
            </a>
            <a href="#officetel-inquiry" className={styles.ctaOutline} style={{ fontSize: '16px', padding: '16px 26px' }}>
              온라인 문의 접수
            </a>
          </div>
        </div>
      </section>

      <MobileInquiryBar />
      <PhotoLightbox
        state={lightbox}
        onClose={() => setLightbox(null)}
        onNavigate={i => setLightbox(prev => prev ? { ...prev, index: i } : prev)}
      />
    </main>
  );
}
