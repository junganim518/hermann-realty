'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { triggerIndexNowForSite } from '@/lib/triggerIndexNow';
import { toggleSitePublished } from '@/lib/siteProjectSync';
import { uploadImage } from '@/lib/uploadImage';
import { CORE_ICON_OPTIONS, isPlaceholder } from '@/lib/sitePageUtils';
import AutoField from './AutoField';
import ArrayFieldEditor from './ArrayFieldEditor';
import TypesManager from './TypesManager';
import PhotosManager from './PhotosManager';
import PricesManager from './PricesManager';
import ImportPanel from './ImportPanel';

type SiteRow = {
  id: string;
  slug: string;
  is_published: boolean;
  name: string | null;
  badge_text: string | null;
  headline: string | null;
  subtitle: string | null;
  hero_image_url: string | null;
  chips: string[];
  stats: { value: string; unit: string; label: string }[];
  core_items: { label: string; value: string; icon: string }[];
  overview_items: { label: string; value: string }[];
  lease_items: { title: string; desc: string }[];
  location_items: { tag: string; title: string; desc: string }[];
  location_map_url: string | null;
  faqs: { q: string; a: string }[];
  cta_phone: string;
  cta_hours: string | null;
  meta_title: string | null;
  meta_description: string | null;
};

type TabKey = 'basic' | 'info' | 'types' | 'photos';
const TAB_LIST: { key: TabKey; label: string }[] = [
  { key: 'basic', label: '기본' },
  { key: 'info', label: '정보' },
  { key: 'types', label: '타입·분양가' },
  { key: 'photos', label: '사진' },
];
const hashToTab = (hash: string): TabKey => {
  const h = hash.replace('#', '');
  return (TAB_LIST.some(t => t.key === h) ? h : 'basic') as TabKey;
};

// 점(●) 표시용 — 빈 문자열/공백/자리표시 문구([... 입력])는 "비어있음"으로 취급
function hasText(v: unknown): boolean {
  if (typeof v !== 'string') return false;
  const t = v.trim();
  return t.length > 0 && !isPlaceholder(t);
}
function isListFilled(rows: any[] | undefined | null, keys: string[]): boolean {
  return !!rows && rows.some(r => keys.some(k => hasText(r?.[k])));
}

function Dot({ filled }: { filled: boolean }) {
  return <span className={`dot ${filled ? 'dot-filled' : 'dot-empty'}`} />;
}

function Section({ title, help, filled, children }: { title: string; help?: string; filled?: boolean; children: React.ReactNode }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '18px 20px', marginBottom: '16px' }}>
      <h2 style={{ fontSize: '15px', fontWeight: 800, color: '#1a1a1a', margin: '0 0 2px', display: 'flex', alignItems: 'center', gap: '7px' }}>
        {filled !== undefined && <Dot filled={filled} />}
        {title}
      </h2>
      {help && <p style={{ fontSize: '12px', color: '#999', margin: '0 0 14px' }}>{help}</p>}
      {!help && <div style={{ marginBottom: '10px' }} />}
      {children}
    </div>
  );
}

function FormRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: '14px' }}>
      <div style={{ fontSize: '13px', fontWeight: 700, color: '#333', marginBottom: '4px' }}>{label}</div>
      {children}
    </div>
  );
}

function ImageField({ label, url, uploading, onUpload, onRemove }: {
  label: string; url: string | null; uploading: boolean; onUpload: (f: File) => void; onRemove: () => void;
}) {
  return (
    <FormRow label={label}>
      {url ? (
        <div style={{ position: 'relative', maxWidth: '320px' }}>
          <img src={url} alt="" style={{ width: '100%', borderRadius: '6px', display: 'block' }} />
          <button onClick={onRemove} style={{ position: 'absolute', top: '6px', right: '6px', width: '26px', height: '26px', borderRadius: '50%', border: 'none', background: 'rgba(0,0,0,0.5)', color: '#fff', cursor: 'pointer' }}>✕</button>
        </div>
      ) : (
        <label style={{ display: 'inline-block', border: '2px dashed #ddd', borderRadius: '6px', padding: '24px 40px', color: '#aaa', fontSize: '13px', cursor: uploading ? 'not-allowed' : 'pointer' }}>
          {uploading ? '업로드 중...' : '+ 이미지 업로드'}
          <input type="file" accept="image/*" disabled={uploading} style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onUpload(f); }} />
        </label>
      )}
    </FormRow>
  );
}

export default function SiteEditorPage() {
  const params = useParams();
  const siteId = params?.id as string;
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [page, setPage] = useState<SiteRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingPublish, setSavingPublish] = useState(false);
  const [uploadingHero, setUploadingHero] = useState(false);
  const [uploadingMap, setUploadingMap] = useState(false);

  const [activeTab, setActiveTab] = useState<TabKey>(() => (typeof window !== 'undefined' ? hashToTab(window.location.hash) : 'basic'));
  const selectTab = (key: TabKey) => {
    setActiveTab(key);
    if (typeof window !== 'undefined') window.history.replaceState(null, '', `#${key}`);
  };

  // 점(●) 표시용 — 저장 전(blur/입력 중) 현재 화면 값을 실시간으로 반영하기 위한 보조 상태.
  // 실제 저장은 그대로 updateColumn/onSave가 처리하며, 아래 상태는 표시 전용이다.
  const [liveDrafts, setLiveDrafts] = useState<Record<string, string>>({});
  const liveDraft = (key: string) => (v: string) => setLiveDrafts(prev => (prev[key] === v ? prev : { ...prev, [key]: v }));
  const [liveRows, setLiveRows] = useState<Record<string, any[]>>({});
  const liveRowsFor = (key: string) => (rows: any[]) => setLiveRows(prev => ({ ...prev, [key]: rows }));
  const [typesFilled, setTypesFilled] = useState(false);
  const [pricesFilled, setPricesFilled] = useState(false);
  const [photosFilled, setPhotosFilled] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { router.replace('/login'); return; }
      setAuthChecked(true);
    });
  }, [router]);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!authChecked || !siteId) return;
    supabase.from('site_pages').select('*').eq('id', siteId).maybeSingle().then(({ data, error }) => {
      if (error) { setErrorMsg(`불러오기 실패: ${error.message}`); setLoading(false); return; }
      if (!data) { setNotFound(true); setLoading(false); return; }
      setPage({
        ...data,
        chips: Array.isArray(data.chips) ? data.chips : [],
        stats: Array.isArray(data.stats) ? data.stats : [],
        core_items: Array.isArray(data.core_items) ? data.core_items : [],
        overview_items: Array.isArray(data.overview_items) ? data.overview_items : [],
        lease_items: Array.isArray(data.lease_items) ? data.lease_items : [],
        location_items: Array.isArray(data.location_items) ? data.location_items : [],
        faqs: Array.isArray(data.faqs) ? data.faqs : [],
      } as SiteRow);
      setLoading(false);
    });
  }, [authChecked, siteId, reloadKey]);

  const updateColumn = async (patch: Record<string, any>): Promise<boolean> => {
    if (!page) return false;
    const { error } = await supabase.from('site_pages').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', page.id);
    if (error) { setErrorMsg(`저장 실패: ${error.message}`); return false; }
    setErrorMsg(null);
    setPage(prev => prev ? { ...prev, ...patch } : prev);
    if (page.is_published) triggerIndexNowForSite(page.slug); // 이미 게시 중이면 수정마다 재알림, 비공개 상태면 생략
    return true;
  };

  const commitField = (field: keyof SiteRow) => (raw: string) => updateColumn({ [field]: raw.trim() || null });

  const handleTogglePublished = async () => {
    if (!page) return;
    const next = !page.is_published;
    const msg = next
      ? '게시하면 방문자와 검색엔진에 공개됩니다. 계속할까요?'
      : '비공개로 전환하면 방문자 페이지가 더 이상 공개되지 않습니다(이후 접속 시 404). 계속할까요?';
    if (!window.confirm(msg)) return;

    setSavingPublish(true);
    const result = await toggleSitePublished(
      { id: page.id, slug: page.slug, name: page.name, subtitle: page.subtitle, badge_text: page.badge_text, hero_image_url: page.hero_image_url },
      next
    );
    setSavingPublish(false);
    if (!result.ok) { setErrorMsg(`게시 상태 저장 실패: ${result.error}`); return; }
    setPage(prev => prev ? { ...prev, is_published: next } : prev);
  };

  const handleHeroUpload = async (file: File) => {
    if (!page) return;
    setUploadingHero(true);
    try {
      const url = await uploadImage(file, `sites/${page.slug}/hero`);
      await updateColumn({ hero_image_url: url });
    } catch (err: any) {
      setErrorMsg(`이미지 업로드 실패: ${err?.message ?? err}`);
    } finally {
      setUploadingHero(false);
    }
  };

  const handleMapUpload = async (file: File) => {
    if (!page) return;
    setUploadingMap(true);
    try {
      const url = await uploadImage(file, `sites/${page.slug}/location`);
      await updateColumn({ location_map_url: url });
    } catch (err: any) {
      setErrorMsg(`이미지 업로드 실패: ${err?.message ?? err}`);
    } finally {
      setUploadingMap(false);
    }
  };

  if (!authChecked) return null;

  // 탭/섹션 점(●) 채워짐 여부 — page가 확정된 아래 분기 안에서만 계산
  let tabFilled: Record<TabKey, boolean> = { basic: false, info: false, types: false, photos: false };
  let basicInfoFilled = false, statsFilled = false, seoFilled = false;
  let chipsFilled = false, coreFilled = false, overviewFilled = false, leaseFilled = false, locationFilled = false, faqsFilled = false;

  if (page) {
    const name = liveDrafts.name ?? page.name ?? '';
    const badge = liveDrafts.badge_text ?? page.badge_text ?? '';
    const headline = liveDrafts.headline ?? page.headline ?? '';
    const subtitle = liveDrafts.subtitle ?? page.subtitle ?? '';
    const ctaPhone = liveDrafts.cta_phone ?? page.cta_phone ?? '';
    const ctaHours = liveDrafts.cta_hours ?? page.cta_hours ?? '';
    const metaTitle = liveDrafts.meta_title ?? page.meta_title ?? '';
    const metaDesc = liveDrafts.meta_description ?? page.meta_description ?? '';

    basicInfoFilled = hasText(name) || hasText(badge) || hasText(headline) || hasText(subtitle) || !!page.hero_image_url || hasText(ctaPhone) || hasText(ctaHours);
    statsFilled = isListFilled(liveRows.stats ?? page.stats, ['value', 'unit', 'label']);
    seoFilled = hasText(metaTitle) || hasText(metaDesc);

    chipsFilled = isListFilled(liveRows.chips ?? page.chips.map(c => ({ value: c })), ['value']);
    coreFilled = isListFilled(liveRows.core_items ?? page.core_items, ['label', 'value']);
    overviewFilled = isListFilled(liveRows.overview_items ?? page.overview_items, ['label', 'value']);
    leaseFilled = isListFilled(liveRows.lease_items ?? page.lease_items, ['title', 'desc']);
    locationFilled = isListFilled(liveRows.location_items ?? page.location_items, ['tag', 'title', 'desc']) || !!page.location_map_url;
    faqsFilled = isListFilled(liveRows.faqs ?? page.faqs, ['q', 'a']);

    tabFilled = {
      basic: basicInfoFilled || statsFilled || seoFilled,
      info: chipsFilled || coreFilled || overviewFilled || leaseFilled || locationFilled || faqsFilled,
      types: typesFilled || pricesFilled,
      photos: photosFilled,
    };
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f4f4f4', padding: '24px 16px' }}>
      <style dangerouslySetInnerHTML={{ __html: `
        .sp-field { border: 1px solid #e3e3e3; border-radius: 6px; height: 36px; font-size: 14px; outline: none; background: #fff; color: #1a1a1a; }
        .sp-field[rows] { height: auto; padding: 8px 10px; }
        .sp-field:not([rows]) { padding: 0 10px; }
        .sp-field:hover { border-color: #bbb; }
        .sp-field:focus { border-color: #c47c30; background: #fffdf8; }
        .sp-field::placeholder { color: #bbb; }

        .dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
        .dot-filled { background: #c47c30; }
        .dot-empty { background: #ddd; }

        .tabbar { display: flex; gap: 8px; overflow-x: auto; -webkit-overflow-scrolling: touch; padding-bottom: 6px; margin-bottom: 16px; }
        .tab-btn { flex-shrink: 0; white-space: nowrap; display: flex; align-items: center; gap: 6px; padding: 9px 16px; border-radius: 8px; border: 1px solid #e3e3e3; background: #fff; color: #555; font-size: 13px; font-weight: 700; cursor: pointer; }
        .tab-btn-active { border-color: #c47c30; background: #fff8f0; color: #c47c30; }

        .afe-row { display: flex; align-items: flex-start; gap: 8px; }
        .afe-handle { font-size: 15px; color: #bbb; padding-top: 7px; flex-shrink: 0; }
        .afe-fields { flex: 1; display: flex; gap: 6px; flex-wrap: wrap; min-width: 0; }
        .afe-field { flex: 1 1 100px; min-width: 100px; }
        .afe-field-select { flex: 0 0 104px; min-width: 104px; }
        .afe-field-label { font-size: 10px; color: #999; margin-bottom: 2px; }
        .afe-select-compact { height: 32px !important; font-size: 12px !important; }
        .afe-del { width: 26px; height: 26px; flex-shrink: 0; border: 1px solid #ddd; border-radius: 4px; background: #fff; color: #c0392b; cursor: pointer; font-size: 12px; align-self: flex-start; }
        .afe-textarea-wrap { margin-top: 6px; padding-left: 24px; }

        .pm-row { display: flex; align-items: flex-end; gap: 8px; flex-wrap: wrap; }
        .pm-field { flex: 1 1 110px; min-width: 110px; }

        @media (max-width: 640px) {
          .afe-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
          .afe-field-select { grid-column: 1 / -1; flex: none; }
          .afe-textarea-wrap { padding-left: 0; }
          .pm-field { flex: 1 1 45%; }
          .tab-btn { padding: 8px 12px; font-size: 12.5px; }
        }
      ` }} />
      <div style={{ maxWidth: '760px', margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <a href="/admin/projects" style={{ fontSize: '13px', color: '#888', textDecoration: 'none' }}>← 프로젝트 목록</a>
            <span style={{ fontSize: '13px', color: '#ccc', margin: '0 6px' }}>|</span>
            <a href="/admin/sites" style={{ fontSize: '13px', color: '#888', textDecoration: 'none' }}>← 현장 목록</a>
            <h1 style={{ fontSize: '20px', fontWeight: 800, color: '#1a1a1a', margin: '4px 0 0' }}>{page?.name || '현장'} 편집</h1>
          </div>
          {page && (
            <div style={{ display: 'flex', gap: '14px' }}>
              <a href={`/admin/sites/${page.id}/preview`} target="_blank" rel="noreferrer" style={{ fontSize: '13px', color: '#888', textDecoration: 'none', fontWeight: 600 }}>미리보기 →</a>
              <a href={`/projects/${page.slug}`} target="_blank" rel="noreferrer" style={{ fontSize: '13px', color: '#c47c30', textDecoration: 'none', fontWeight: 600 }}>방문자 페이지 보기 →</a>
            </div>
          )}
        </div>

        {errorMsg && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '13px', borderRadius: '6px', padding: '10px 14px', marginBottom: '14px', display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg(null)} style={{ background: 'none', border: 'none', color: '#b91c1c', cursor: 'pointer', fontWeight: 700, flexShrink: 0 }}>✕</button>
          </div>
        )}

        {loading ? (
          <p style={{ textAlign: 'center', color: '#aaa', padding: '40px' }}>불러오는 중...</p>
        ) : notFound || !page ? (
          <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '40px 20px', textAlign: 'center', color: '#888', fontSize: '14px' }}>
            현장을 찾을 수 없습니다.
          </div>
        ) : (
          <>
            {/* 게시 토글 — 탭과 무관하게 항상 최상단에 고정 노출 */}
            <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '16px 20px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '14px' }}>
              <button
                onClick={handleTogglePublished}
                disabled={savingPublish}
                role="switch"
                aria-checked={page.is_published}
                style={{
                  width: '52px', height: '28px', borderRadius: '14px', border: 'none', cursor: savingPublish ? 'default' : 'pointer',
                  background: page.is_published ? '#16a34a' : '#ccc', position: 'relative', transition: 'background 0.15s', flexShrink: 0,
                  opacity: savingPublish ? 0.6 : 1,
                }}
              >
                <span style={{ position: 'absolute', top: '3px', left: page.is_published ? '27px' : '3px', width: '22px', height: '22px', borderRadius: '50%', background: '#fff', transition: 'left 0.15s', boxShadow: '0 1px 3px rgba(0,0,0,0.3)' }} />
              </button>
              <div style={{ fontWeight: 700, fontSize: '14px', color: page.is_published ? '#16a34a' : '#666' }}>
                {page.is_published ? '게시 중 — 방문자와 검색엔진에 공개됩니다' : '비공개 — 방문자에게 보이지 않습니다(404)'}
              </div>
            </div>

            <div className="tabbar">
              {TAB_LIST.map(tab => (
                <button key={tab.key} type="button" onClick={() => selectTab(tab.key)} className={`tab-btn ${activeTab === tab.key ? 'tab-btn-active' : ''}`}>
                  <Dot filled={tabFilled[tab.key]} />
                  {tab.label}
                </button>
              ))}
            </div>

            {/* 탭 내용은 unmount하지 않고 display:none으로만 숨김 — 숨긴 탭의 미저장 입력(타입/분양가/사진 로드 상태 등)도 유지 */}
            <div style={{ display: activeTab === 'basic' ? 'block' : 'none' }}>
              <ImportPanel siteId={page.id} onApplied={() => setReloadKey(k => k + 1)} />

              <Section title="기본 정보" filled={basicInfoFilled}>
                <FormRow label="현장명"><AutoField value={page.name ?? ''} commit={commitField('name')} placeholder="예: 신길 JS타워" onLiveChange={liveDraft('name')} /></FormRow>
                <FormRow label="상단 뱃지 문구"><AutoField value={page.badge_text ?? ''} commit={commitField('badge_text')} placeholder="예: SINSIL · OFFICE · 분양" onLiveChange={liveDraft('badge_text')} /></FormRow>
                <FormRow label="제목(헤드라인)" ><AutoField value={page.headline ?? ''} commit={commitField('headline')} placeholder="줄바꿈하려면 Shift+Enter" autoGrow onLiveChange={liveDraft('headline')} /></FormRow>
                <FormRow label="부제"><AutoField value={page.subtitle ?? ''} commit={commitField('subtitle')} placeholder="미입력" autoGrow onLiveChange={liveDraft('subtitle')} /></FormRow>
                <ImageField label="히어로 이미지" url={page.hero_image_url} uploading={uploadingHero} onUpload={handleHeroUpload} onRemove={() => updateColumn({ hero_image_url: null })} />
                <FormRow label="전화번호"><AutoField value={page.cta_phone ?? ''} commit={commitField('cta_phone')} placeholder="010-8680-8151" onLiveChange={liveDraft('cta_phone')} /></FormRow>
                <FormRow label="운영시간"><AutoField value={page.cta_hours ?? ''} commit={commitField('cta_hours')} placeholder="예: 평일 09:00~18:00" onLiveChange={liveDraft('cta_hours')} /></FormRow>
              </Section>

              <Section title="숫자 띠" help="값/단위/설명을 따로 입력합니다(예: 150 / m / 지하철역까지). 비어 있으면 섹션이 숨겨집니다." filled={statsFilled}>
                <ArrayFieldEditor
                  items={page.stats}
                  fields={[{ key: 'value', label: '값', placeholder: '150' }, { key: 'unit', label: '단위', placeholder: 'm' }, { key: 'label', label: '설명', placeholder: '지하철역까지' }]}
                  emptyItem={{ value: '', unit: '', label: '' }}
                  onSave={items => updateColumn({ stats: items })}
                  addLabel="+ 숫자 추가"
                  onRowsChange={liveRowsFor('stats')}
                />
              </Section>

              <Section title="SEO" help="비워두면 현장명 기반 기본값이 사용됩니다." filled={seoFilled}>
                <FormRow label="meta title"><AutoField value={page.meta_title ?? ''} commit={commitField('meta_title')} placeholder="미입력(기본값 사용)" onLiveChange={liveDraft('meta_title')} /></FormRow>
                <FormRow label="meta description"><AutoField value={page.meta_description ?? ''} commit={commitField('meta_description')} placeholder="미입력(기본값 사용)" autoGrow onLiveChange={liveDraft('meta_description')} /></FormRow>
              </Section>
            </div>

            <div style={{ display: activeTab === 'info' ? 'block' : 'none' }}>
              <Section title="히어로 칩(알약 태그)" help="짧은 특징 태그를 추가하세요. 비어 있으면 표시되지 않습니다." filled={chipsFilled}>
                <ArrayFieldEditor
                  items={page.chips.map(c => ({ value: c }))}
                  fields={[{ key: 'value', label: '태그', placeholder: '예: 역세권' }]}
                  emptyItem={{ value: '' }}
                  onSave={items => updateColumn({ chips: items.map((i: any) => i.value) })}
                  addLabel="+ 태그 추가"
                  onRowsChange={liveRowsFor('chips')}
                />
              </Section>

              <Section title="01 핵심 정보" help="아이콘을 선택하고 라벨/값을 입력하세요. 비어 있으면 섹션이 숨겨집니다." filled={coreFilled}>
                <ArrayFieldEditor
                  items={page.core_items}
                  fields={[
                    { key: 'icon', label: '아이콘', type: 'select', options: CORE_ICON_OPTIONS },
                    { key: 'label', label: '라벨', placeholder: '타입' },
                    { key: 'value', label: '값', placeholder: '오피스 전용 29㎡' },
                  ]}
                  emptyItem={{ label: '', value: '', icon: '' }}
                  onSave={items => updateColumn({ core_items: items })}
                  addLabel="+ 핵심 정보 추가"
                  onRowsChange={liveRowsFor('core_items')}
                />
              </Section>

              <Section title="02 단지 개요·사업 정보" help="비어 있으면 섹션이 숨겨집니다." filled={overviewFilled}>
                <ArrayFieldEditor
                  items={page.overview_items}
                  fields={[{ key: 'label', label: '항목', placeholder: '규모' }, { key: 'value', label: '내용', placeholder: '지하 3층~지상 15층' }]}
                  emptyItem={{ label: '', value: '' }}
                  onSave={items => updateColumn({ overview_items: items })}
                  addLabel="+ 개요 항목 추가"
                  onRowsChange={liveRowsFor('overview_items')}
                />
              </Section>

              <Section title="06 임대차 현황" help="번호가 자동으로 붙는 카드 목록입니다. 비어 있으면 섹션이 숨겨집니다." filled={leaseFilled}>
                <ArrayFieldEditor
                  items={page.lease_items}
                  fields={[{ key: 'title', label: '제목', placeholder: '예: 1층 상가 임대 중' }, { key: 'desc', label: '설명', placeholder: '미입력', type: 'textarea' }]}
                  emptyItem={{ title: '', desc: '' }}
                  onSave={items => updateColumn({ lease_items: items })}
                  addLabel="+ 임대차 현황 추가"
                  onRowsChange={liveRowsFor('lease_items')}
                />
              </Section>

              <Section title="07 입지·주거 환경" help="태그(선택)/제목/설명을 입력하세요. 비어 있으면 섹션이 숨겨집니다." filled={locationFilled}>
                <ImageField label="위치도 이미지(선택)" url={page.location_map_url} uploading={uploadingMap} onUpload={handleMapUpload} onRemove={() => updateColumn({ location_map_url: null })} />
                <ArrayFieldEditor
                  items={page.location_items}
                  fields={[{ key: 'tag', label: '태그(선택)', placeholder: '예: 교통' }, { key: 'title', label: '제목', placeholder: '7호선 신풍역 도보 5분' }, { key: 'desc', label: '설명', placeholder: '미입력', type: 'textarea' }]}
                  emptyItem={{ tag: '', title: '', desc: '' }}
                  onSave={items => updateColumn({ location_items: items })}
                  addLabel="+ 입지 항목 추가"
                  onRowsChange={liveRowsFor('location_items')}
                />
              </Section>

              <Section title="08 자주 묻는 질문" help="비어 있으면 섹션이 숨겨집니다." filled={faqsFilled}>
                <ArrayFieldEditor
                  items={page.faqs}
                  fields={[{ key: 'q', label: '질문', placeholder: '분양가는 어떻게 되나요?' }, { key: 'a', label: '답변', placeholder: '미입력', type: 'textarea' }]}
                  emptyItem={{ q: '', a: '' }}
                  onSave={items => updateColumn({ faqs: items })}
                  addLabel="+ 질문 추가"
                  onRowsChange={liveRowsFor('faqs')}
                />
              </Section>
            </div>

            <div style={{ display: activeTab === 'types' ? 'block' : 'none' }}>
              <Section title="03 타입별 평면도" help="타입 추가 후 평면도 이미지와 면적 정보를 입력하세요. 분양 완료 호실은 캡션 끝에 (분양완료)를 붙이면 흑백+도장 처리됩니다." filled={typesFilled}>
                <TypesManager key={reloadKey} siteId={page.id} onError={setErrorMsg} onFilledChange={setTypesFilled} />
              </Section>

              <Section title="05 층별 분양가" help="공개 범위 문구만 방문자에게 보입니다. 정확한 금액은 관리자만 조회 가능합니다." filled={pricesFilled}>
                <PricesManager key={reloadKey} siteId={page.id} onError={setErrorMsg} onFilledChange={setPricesFilled} />
              </Section>
            </div>

            <div style={{ display: activeTab === 'photos' ? 'block' : 'none' }}>
              <Section title="04 사진" help="여러 장 업로드 가능, 끌어서 순서 변경. 1번째 사진이 대표(큰) 사진입니다." filled={photosFilled}>
                <PhotosManager siteId={page.id} onError={setErrorMsg} onFilledChange={setPhotosFilled} />
              </Section>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
