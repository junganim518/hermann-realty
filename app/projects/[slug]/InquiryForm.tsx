'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import styles from './project.module.css';

const INTEREST_OPTIONS = ['실거주', '투자', '기타'];

// officetel 분양 문의 폼(OfficetelInquiryForm.tsx)과 같은 저장 구조(inquiries 테이블) —
// 메시지 맨 앞에 현장명을 접두로 붙여 어느 분양 페이지에서 들어온 문의인지 구분한다.
export default function InquiryForm({ siteName }: { siteName: string }) {
  const [interest, setInterest] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [memo, setMemo] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed) { alert('개인정보 수집 및 이용에 동의해주세요.'); return; }
    if (!name.trim() || !phone.trim()) { alert('이름과 연락처는 필수입니다.'); return; }

    setSubmitting(true);
    const message = [
      `[${siteName}]`,
      interest ? `관심 구분: ${interest}` : '',
      memo.trim() ? `문의 내용: ${memo.trim()}` : '',
    ].filter(Boolean).join('\n');

    const { error } = await supabase.from('inquiries').insert({
      inquiry_type: '분양 문의',
      name: name.trim(),
      phone: phone.trim(),
      transaction_type: '분양',
      message,
    });

    if (error) { alert(`제출 실패: ${error.message}`); setSubmitting(false); return; }
    setSubmitted(true);
    setSubmitting(false);
  };

  if (submitted) {
    return (
      <div className={styles.inquirySubmitted}>
        <div className={styles.inquirySubmittedIcon}>✅</div>
        <p className={styles.inquirySubmittedTitle}>문의가 접수됐습니다</p>
        <p className={styles.inquirySubmittedDesc}>헤르만부동산에서 곧 연락드리겠습니다.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={styles.inquiryForm}>
      <div>
        <label className={styles.inquiryLabel}>관심 구분</label>
        <div className={styles.inquiryInterestRow}>
          {INTEREST_OPTIONS.map(opt => (
            <button
              key={opt}
              type="button"
              onClick={() => setInterest(prev => prev === opt ? '' : opt)}
              className={`${styles.inquiryInterestBtn} ${interest === opt ? styles.inquiryInterestBtnActive : ''}`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.inquiryRow2}>
        <div>
          <label className={styles.inquiryLabel}>이름 *</label>
          <input type="text" className={styles.inquiryInput} value={name} onChange={e => setName(e.target.value)} placeholder="홍길동" required />
        </div>
        <div>
          <label className={styles.inquiryLabel}>연락처 *</label>
          <input type="tel" className={styles.inquiryInput} value={phone} onChange={e => setPhone(e.target.value)} placeholder="010-0000-0000" required />
        </div>
      </div>
      <div>
        <label className={styles.inquiryLabel}>문의 내용</label>
        <textarea
          className={styles.inquiryTextarea}
          value={memo} onChange={e => setMemo(e.target.value)}
          placeholder="궁금하신 점을 자유롭게 남겨주세요"
          rows={3}
        />
      </div>
      <label className={styles.inquiryAgree}>
        <input
          type="checkbox"
          checked={agreed}
          onChange={e => setAgreed(e.target.checked)}
        />
        개인정보(이름·연락처)를 분양 상담 목적으로 수집·이용함에 동의합니다.
      </label>
      <button type="submit" disabled={submitting} className={styles.inquirySubmitBtn}>
        {submitting ? '제출 중...' : '분양 문의 접수하기'}
      </button>
    </form>
  );
}
