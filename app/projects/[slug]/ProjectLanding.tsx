'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Phone, Home, Ruler, Tag, CalendarCheck, Settings2, Car, Bath, Receipt, FileCheck, MapPin, Building2,
} from 'lucide-react';
import Lightbox, { type LightboxState } from './Lightbox';
import InquiryForm from './InquiryForm';
import CountUpValue from './CountUpValue';
import {
  cleanText, cleanChips, cleanStats, cleanCoreItems, cleanOverviewItems,
  cleanLeaseItems, cleanLocationItems, cleanFaqs, cleanAreaRows,
} from '@/lib/sitePageUtils';
import styles from './project.module.css';

// select('*') 로 읽으므로(사이트 진화에 대비) 모든 필드를 optional로 둔다.
export type SitePageData = {
  id: string;
  slug: string;
  is_published?: boolean; // 공개 뷰(site_pages_public)에는 없는 컬럼 — 관리자 미리보기(원본 테이블)에서만 쓰임
  name?: string | null;
  badge_text?: string | null;
  headline?: string | null;
  subtitle?: string | null;
  hero_image_url?: string | null;
  chips?: unknown;
  stats?: unknown;
  core_items?: unknown;
  overview_items?: unknown;
  lease_items?: unknown;
  location_items?: unknown;
  location_map_url?: string | null;
  faqs?: unknown;
  cta_phone?: string | null;
  cta_hours?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  updated_at?: string | null;
  published_at?: string | null;
};

export type SiteType = {
  id: string;
  site_id: string;
  name?: string | null;
  unit_count?: number | null;
  area_rows?: unknown;
  plan_image_1?: string | null;
  plan_image_2?: string | null;
  plan_caption_1?: string | null;
  plan_caption_2?: string | null;
  sort: number;
};

export type SitePhoto = {
  id: string;
  site_id: string;
  image_url: string;
  label?: string | null;
  is_image_cut?: boolean | null;
  sort: number;
};

export type SitePrice = {
  id: string;
  site_id: string;
  type_name?: string | null;
  floor_label?: string | null;
  range_text?: string | null;
  sort: number;
};

const CORE_ICON_MAP: Record<string, typeof Home> = {
  type: Home,
  area: Ruler,
  price: Tag,
  movein: CalendarCheck,
  option: Settings2,
  parking: Car,
  room: Bath,
  maintenance: Receipt,
  approval: FileCheck,
  location: MapPin,
  building: Building2,
};

function SectionHead({ number, eyebrow, title }: { number: number; eyebrow: string; title: string }) {
  return (
    <div className={styles.sectionHead}>
      <span className={styles.sectionNumber} aria-hidden="true">{String(number).padStart(2, '0')}</span>
      <div className={styles.sectionHeadText}>
        <span className={styles.sectionEyebrow}>{eyebrow}</span>
        <h2 className={styles.sectionTitle}>{title}</h2>
      </div>
      <span className={styles.sectionHeadLine} aria-hidden="true" />
    </div>
  );
}

// "(분양완료)" 캡션 표기 — officetelParsers.ts의 parseFloorplanCaption과 같은 규칙.
function parsePlanCaption(caption?: string | null): { text: string | null; isSoldOut: boolean } {
  const clean = cleanText(caption);
  if (!clean) return { text: null, isSoldOut: false };
  const isSoldOut = /\(?\s*분양완료\s*\)?/.test(clean);
  const text = clean.replace(/\(?\s*분양완료\s*\)?/g, '').trim();
  return { text: text || null, isSoldOut };
}

export default function ProjectLanding({
  data, types, photos, prices,
}: {
  data: SitePageData;
  types: SiteType[];
  photos: SitePhoto[];
  prices: SitePrice[];
}) {
  const [lightbox, setLightbox] = useState<LightboxState>(null);
  // 하단 고정 바 여백(spacer)을 body 맨 끝(사이트 푸터 아래)에 포털로 붙인다 —
  // 본문(문의 영역) 안에 두면 푸터 바로 위에 불필요한 흰 공간이 생기기 때문.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const name = cleanText(data.name) ?? '분양 안내';
  const badgeText = cleanText(data.badge_text);
  const headline = cleanText(data.headline) ?? name;
  const subtitle = cleanText(data.subtitle);
  const heroImage = cleanText(data.hero_image_url);
  const chips = useMemo(() => cleanChips(data.chips), [data.chips]);
  const statsItems = useMemo(() => cleanStats(data.stats), [data.stats]);
  const coreItems = useMemo(() => cleanCoreItems(data.core_items), [data.core_items]);
  const overviewItems = useMemo(() => cleanOverviewItems(data.overview_items), [data.overview_items]);
  const leaseItems = useMemo(() => cleanLeaseItems(data.lease_items), [data.lease_items]);
  const locationItems = useMemo(() => cleanLocationItems(data.location_items), [data.location_items]);
  const faqItems = useMemo(() => cleanFaqs(data.faqs), [data.faqs]);
  const locationMapUrl = cleanText(data.location_map_url);
  const ctaPhone = cleanText(data.cta_phone) ?? '010-8680-8151';
  const ctaPhoneDigits = ctaPhone.replace(/[^0-9]/g, '');
  const ctaHours = cleanText(data.cta_hours);

  const validTypes = useMemo(() => types.filter(t => cleanText(t.name)), [types]);
  const validPhotos = useMemo(() => photos.filter(p => cleanText(p.image_url)), [photos]);
  const validPrices = useMemo(() => prices.filter(p => cleanText(p.range_text)), [prices]);
  const priceGroups = useMemo(() => {
    const groups: { typeName: string; rows: SitePrice[] }[] = [];
    for (const p of validPrices) {
      const typeName = cleanText(p.type_name) ?? '';
      let group = groups.find(g => g.typeName === typeName);
      if (!group) { group = { typeName, rows: [] }; groups.push(group); }
      group.rows.push(p);
    }
    return groups;
  }, [validPrices]);

  // 보이는 섹션만 순서대로 번호를 다시 매긴다(비어서 숨겨진 섹션은 번호를 건너뛰지 않음).
  const hasCoreItems = coreItems.length > 0;
  const hasOverview = overviewItems.length > 0;
  const hasTypes = validTypes.length > 0;
  const hasPhotos = validPhotos.length > 0;
  const hasPrices = priceGroups.length > 0;
  const hasLease = leaseItems.length > 0;
  const hasLocation = locationItems.length > 0;
  const hasFaq = faqItems.length > 0;

  let n = 0;
  const num = {
    core: hasCoreItems ? ++n : 0,
    overview: hasOverview ? ++n : 0,
    types: hasTypes ? ++n : 0,
    photos: hasPhotos ? ++n : 0,
    prices: hasPrices ? ++n : 0,
    lease: hasLease ? ++n : 0,
    location: hasLocation ? ++n : 0,
    faq: hasFaq ? ++n : 0,
  };

  // 배경 교차: beige/white/navy 순환표에서 숨겨진 섹션이 있어도 연속된 두 섹션이
  // 같은 배경이 되지 않도록 직전에 "보인" 섹션 기준으로 보정한다. 분양가(navy)는 고정.
  type Bg = 'beige' | 'white' | 'navy';
  const sectionDefs: { key: keyof typeof num; visible: boolean; canonical: Bg }[] = [
    { key: 'core', visible: hasCoreItems, canonical: 'beige' },
    { key: 'overview', visible: hasOverview, canonical: 'white' },
    { key: 'types', visible: hasTypes, canonical: 'beige' },
    { key: 'photos', visible: hasPhotos, canonical: 'white' },
    { key: 'prices', visible: hasPrices, canonical: 'navy' },
    { key: 'lease', visible: hasLease, canonical: 'beige' },
    { key: 'location', visible: hasLocation, canonical: 'white' },
    { key: 'faq', visible: hasFaq, canonical: 'beige' },
  ];
  const resolvedBg: Partial<Record<keyof typeof num, Bg>> = {};
  {
    let lastBg: Bg | null = null;
    for (const s of sectionDefs) {
      if (!s.visible) continue;
      let bg = s.canonical;
      if (bg !== 'navy' && bg === lastBg) bg = bg === 'beige' ? 'white' : 'beige';
      resolvedBg[s.key] = bg;
      lastBg = bg;
    }
  }
  const bgClass = (bg?: Bg) => (bg === 'navy' ? styles.sectionNavy : bg === 'white' ? styles.sectionWhite : styles.sectionBeige);
  // 숫자 띠(stats) 바로 다음 "보이는" 섹션의 배경이 navy가 아니면, 히어로-배경 사이 흰 띠 방지용 보정을 적용
  const firstVisibleKey = sectionDefs.find(s => s.visible)?.key ?? null;
  const liftFirstSection = statsItems.length > 0 && !!firstVisibleKey && resolvedBg[firstVisibleKey] !== 'navy';
  const sectionClass = (key: keyof typeof num) =>
    `${bgClass(resolvedBg[key])}${key === firstVisibleKey && liftFirstSection ? ` ${styles.liftedAfterStats}` : ''}`;

  const photoLightboxList = validPhotos.map(p => ({ id: p.id, url: p.image_url, caption: cleanText(p.label) }));
  const openPhoto = (index: number) => setLightbox({ photos: photoLightboxList, index });

  const mainPhoto = validPhotos[0];
  const secondaryPhotos = validPhotos.slice(1, 5);

  return (
    <main className={styles.root}>
      {/* ── 히어로 ── */}
      <section className={styles.heroSection}>
        <div className={styles.heroSplit}>
          <div className={heroImage ? styles.heroLeft : `${styles.heroLeft} ${styles.heroLeftNoImage}`}>
            {badgeText && (
              <div className={styles.heroBadge}>
                <span className={styles.heroBadgeLine} aria-hidden="true" />
                <span className={styles.heroBadgeText}>{badgeText}</span>
              </div>
            )}
            <h1 className={styles.heroTitle}>
              {headline.split('\n').map((line, i, arr) => (
                <span key={i}>
                  {line}
                  {i < arr.length - 1 && <br />}
                </span>
              ))}
            </h1>
            {subtitle && <p className={styles.heroSubtitle}>{subtitle}</p>}
            {chips.length > 0 && (
              <div className={styles.heroChipsRow}>
                {chips.map((c, i) => <span key={i} className={styles.heroChip}>{c}</span>)}
              </div>
            )}
            <div className={styles.ctaGroup}>
              <a href={`tel:${ctaPhoneDigits}`} className={styles.ctaBtn}>
                <Phone size={16} strokeWidth={2} />
                전화 상담
              </a>
              <a href="#inquiry" className={styles.ctaOutline}>문의하기</a>
            </div>
          </div>
          {heroImage && (
            <div className={styles.heroRight}>
              <div className={styles.heroImageFrame}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={heroImage} alt={name} className={styles.heroImg} />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── 숫자 띠 ── */}
      {statsItems.length > 0 && (
        <div className={styles.statsBandWrap}>
          <div className={styles.wrap}>
            <div className={styles.statsBand}>
              <div className={styles.statsGrid}>
                {statsItems.map((s, i) => (
                  <div key={i} className={styles.statItem}>
                    <div className={styles.statValueRow}>
                      <span className={styles.statValue}><CountUpValue value={s.value} /></span>
                      {s.unit && <span className={styles.statUnit}>{s.unit}</span>}
                    </div>
                    {s.label && <div className={styles.statLabel}>{s.label}</div>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 01 핵심 정보 ── */}
      {hasCoreItems && (
        <section className={sectionClass('core')}>
          <div className={styles.wrap}>
            <SectionHead number={num.core} eyebrow="Overview" title="핵심 정보" />
            <div className={styles.coreGrid}>
              {coreItems.map((item, i) => {
                const Icon = CORE_ICON_MAP[item.icon] ?? Home;
                return (
                  <div key={i} className={styles.coreCard}>
                    <div className={styles.coreIconWrap}>
                      <Icon size={24} color="#a8642a" strokeWidth={1.8} />
                    </div>
                    <div className={styles.coreTextWrap}>
                      <div className={styles.coreLabel}>{item.label}</div>
                      <div className={styles.coreValue}>{item.value}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ── 02 단지 개요·사업 정보 ── */}
      {hasOverview && (
        <section className={sectionClass('overview')}>
          <div className={styles.wrap}>
            <SectionHead number={num.overview} eyebrow="Complex" title="단지 개요·사업 정보" />
            <div className={styles.overviewGrid}>
              <div className={styles.overviewCol}>
                {overviewItems.slice(0, Math.ceil(overviewItems.length / 2)).map((o, i) => (
                  <div key={i} className={styles.overviewRow}>
                    <span className={styles.overviewLabel}>{o.label}</span>
                    <span className={styles.overviewValue}>{o.value}</span>
                  </div>
                ))}
              </div>
              <div className={styles.overviewCol}>
                {overviewItems.slice(Math.ceil(overviewItems.length / 2)).map((o, i) => (
                  <div key={i} className={styles.overviewRow}>
                    <span className={styles.overviewLabel}>{o.label}</span>
                    <span className={styles.overviewValue}>{o.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── 03 타입별 평면도 ── */}
      {hasTypes && (
        <section className={sectionClass('types')}>
          <div className={styles.wrap}>
            <SectionHead number={num.types} eyebrow="Floor Plan" title="타입별 평면도" />
            <div className={styles.typesGrid}>
            {validTypes.map(t => {
              const areaRows = cleanAreaRows(t.area_rows);
              const plans = [
                { url: cleanText(t.plan_image_1), caption: t.plan_caption_1 },
                { url: cleanText(t.plan_image_2), caption: t.plan_caption_2 },
              ].filter(p => p.url) as { url: string; caption?: string | null }[];
              const typeLightboxList = plans.map((p, i) => ({ id: `${t.id}-${i}`, url: p.url, caption: parsePlanCaption(p.caption).text }));
              return (
                <div key={t.id} className={styles.typeCard}>
                  <div className={styles.typeHeader}>
                    <span className={styles.typeName}>{cleanText(t.name)}</span>
                    {t.unit_count != null && t.unit_count > 0 && (
                      <span className={styles.typeCountBadge}>{t.unit_count}실</span>
                    )}
                  </div>
                  <div className={styles.typeBody}>
                    {plans.length > 0 && (
                      <div className={styles.planImagesRow}>
                        {plans.map((p, i) => {
                          const { text, isSoldOut } = parsePlanCaption(p.caption);
                          return (
                            <div key={i}>
                              <button
                                type="button"
                                className={styles.planImageWrap}
                                onClick={() => setLightbox({ photos: typeLightboxList, index: i })}
                                aria-label="평면도 확대"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={p.url} alt={text || '평면도'} className={`${styles.planImg} ${isSoldOut ? styles.planImgSoldOut : ''}`} />
                                {isSoldOut && <span className={styles.soldOutStamp}>분양 완료</span>}
                              </button>
                              {text && <p className={styles.planCaption}>{text}</p>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {areaRows.length > 0 && (
                      <div className={styles.areaRows}>
                        {areaRows.map((row, i) => (
                          <div key={i} className={styles.areaRow}>
                            <span className={styles.areaRowLabel}>{row.label}</span>
                            <span className={styles.areaRowValue}>{row.value}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            </div>
            <p className={styles.noteCenter}>※ 평면도는 소비자의 이해를 돕기 위한 것으로 실제와 차이가 있을 수 있습니다.</p>
          </div>
        </section>
      )}

      {/* ── 04 사진 ── */}
      {hasPhotos && (
        <section className={sectionClass('photos')}>
          <div className={styles.wrap}>
            <SectionHead number={num.photos} eyebrow="Gallery" title="사진" />
            <div className={styles.photoGrid}>
              <button type="button" className={styles.photoTile} onClick={() => openPhoto(0)} aria-label="사진 확대">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mainPhoto.image_url} alt={cleanText(mainPhoto.label) ?? ''} className={styles.photoImg} />
                {cleanText(mainPhoto.label) && <span className={styles.photoLabel}>{mainPhoto.label}</span>}
                {mainPhoto.is_image_cut && <span className={styles.imageCutBadge}>이미지컷</span>}
              </button>
              {secondaryPhotos.length > 0 && (
                <div className={styles.photoGridSecondary}>
                  {secondaryPhotos.map((p, i) => {
                    const isOverlay = validPhotos.length > 5 && i === secondaryPhotos.length - 1;
                    return (
                      <button key={p.id} type="button" className={styles.photoTile} onClick={() => openPhoto(i + 1)} aria-label="사진 확대">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.image_url} alt={cleanText(p.label) ?? ''} className={styles.photoImg} />
                        {!isOverlay && cleanText(p.label) && <span className={styles.photoLabel}>{p.label}</span>}
                        {!isOverlay && p.is_image_cut && <span className={styles.imageCutBadge}>이미지컷</span>}
                        {isOverlay && <span className={styles.photoMoreOverlay}>+{validPhotos.length - 5}장 더보기</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <p className={styles.sectionNote}>※ 사진은 이미지컷이거나 소비자의 이해를 돕기 위한 것으로 실제와 차이가 있을 수 있습니다.</p>
          </div>
        </section>
      )}

      {/* ── 05 층별 분양가 ── */}
      {hasPrices && (
        <section className={sectionClass('prices')}>
          <div className={styles.wrap}>
            <SectionHead number={num.prices} eyebrow="Price" title="층별 분양가" />
            <p className={styles.priceNoteMobile}>정확한 금액은 상담 시 안내</p>
            <div className={styles.priceGroupsRow}>
            {priceGroups.map((g, gi) => (
              <div key={gi} className={styles.priceTypeGroup}>
                {g.typeName && <h3 className={styles.priceTypeTitle}>{g.typeName}</h3>}
                {g.rows.map(row => (
                  <div key={row.id} className={styles.priceFloorCard}>
                    <div className={styles.priceFloorLeft}>
                      <div className={styles.priceFloorLabel}>{cleanText(row.floor_label) ?? '-'}</div>
                      <div className={styles.priceFloorNote}>정확한 금액은 상담 시 안내</div>
                    </div>
                    <div className={styles.priceRangeText}>{row.range_text}</div>
                  </div>
                ))}
              </div>
            ))}
            </div>
            <p className={styles.sectionNote}>※ 층별 대략의 가격대를 안내하는 표기입니다. 금액은 변동될 수 있으며 정확한 분양가는 공급계약서 기준으로 상담 시 안내드립니다.</p>
          </div>
        </section>
      )}

      {/* ── 06 임대차 현황 ── */}
      {hasLease && (
        <section className={sectionClass('lease')}>
          <div className={styles.wrap}>
            <SectionHead number={num.lease} eyebrow="Lease" title="임대차 현황" />
            <div className={styles.leaseGrid}>
              {leaseItems.map((item, i) => (
                <div key={i} className={styles.leaseCard}>
                  <div className={styles.leaseNumber}>{i + 1}</div>
                  <h3 className={styles.leaseTitle}>{item.title}</h3>
                  {item.desc && <p className={styles.leaseDesc}>{item.desc}</p>}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── 07 입지·주거 환경 ── */}
      {hasLocation && (
        <section className={sectionClass('location')}>
          <div className={styles.wrap}>
            <SectionHead number={num.location} eyebrow="Location" title="입지·주거 환경" />
            <div className={styles.locationGrid}>
              {locationMapUrl && (
                <div className={styles.locationImageWrap}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={locationMapUrl} alt="위치도" className={styles.locationImg} />
                </div>
              )}
              <div className={locationMapUrl ? styles.locationList : styles.locationListFull}>
                {locationItems.map((item, i) => (
                  <div key={i} className={styles.locationItem}>
                    {item.tag && (
                      <div className={styles.locationItemTagWrap}>
                        <span className={styles.locationItemTag}>{item.tag}</span>
                      </div>
                    )}
                    <div className={styles.locationItemBody}>
                      <h3 className={styles.locationItemTitle}>{item.title}</h3>
                      {item.desc && <p className={styles.locationItemDesc}>{item.desc}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── 08 자주 묻는 질문 ── */}
      {hasFaq && (
        <section className={sectionClass('faq')}>
          <div className={styles.wrapNarrow}>
            <SectionHead number={num.faq} eyebrow="Faq" title="자주 묻는 질문" />
            {faqItems.map((item, i) => (
              <details key={i} className={styles.faqItem}>
                <summary className={styles.faqQ}>
                  <span className={styles.faqBadge}>Q</span>
                  <span>{item.q}</span>
                  <span className={styles.faqToggle}>+</span>
                </summary>
                <div className={styles.faqA}>{item.a}</div>
              </details>
            ))}
          </div>
        </section>
      )}

      {/* ── 문의 ── */}
      <section id="inquiry" className={styles.sectionNavy}>
        <div className={`${styles.wrap} ${styles.contactGrid}`}>
          <div className={styles.contactSection} style={{ textAlign: 'left' }}>
            <div className={styles.contactGoldLine} style={{ margin: '0 0 20px' }} aria-hidden="true" />
            <h2 className={styles.contactTitle}>분양 문의는 헤르만부동산에 연락하세요</h2>
            <a href={`tel:${ctaPhoneDigits}`} className={styles.contactPhoneBig}>{ctaPhone}</a>
            {ctaHours && <p className={styles.contactHours}>{ctaHours}</p>}
            <div className={styles.ctaGroup}>
              <a href={`tel:${ctaPhoneDigits}`} className={styles.ctaBtn}><Phone size={16} strokeWidth={2} />전화 상담</a>
            </div>
          </div>
          <div className={styles.inquiryCard}>
            <h3 className={styles.inquiryCardTitle}>온라인 문의</h3>
            <InquiryForm siteName={name} />
          </div>
        </div>
        <div className={styles.wrap}>
          <p className={styles.contactDisclaimer}>
            본 페이지는 분양 안내 참고용으로, 단정적인 수익·공실·가격 보장을 의미하지 않습니다.
            정확한 분양 조건과 가격은 헤르만부동산 상담을 통해 확인하시기 바랍니다.
          </p>
        </div>
      </section>

      {/* ── 모바일 하단 고정 바 ── */}
      <div className={styles.mobileBar}>
        <a href={`tel:${ctaPhoneDigits}`} className={`${styles.mobileBarBtn} ${styles.mobileBarCall}`}>전화 상담</a>
        <a href="#inquiry" className={`${styles.mobileBarBtn} ${styles.mobileBarInquiry}`}>문의하기</a>
      </div>
      {mounted && createPortal(<div className={styles.mobileBarSpacer} />, document.body)}

      <Lightbox
        state={lightbox}
        onClose={() => setLightbox(null)}
        onNavigate={i => setLightbox(prev => prev ? { ...prev, index: i } : prev)}
      />
    </main>
  );
}
