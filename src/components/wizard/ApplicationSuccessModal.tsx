import React, { useEffect, useState } from 'react';
import { useScholarship } from '../../context/ScholarshipContext';

const RATING_LABELS = ['', 'ควรปรับปรุงมาก', 'ควรปรับปรุง', 'พอใช้', 'ดี', 'ดีมาก'];
const MAX_COMMENT = 300;

/**
 * ป๊อปอัพหลังยื่นใบสมัครสำเร็จ: ต้องให้ดาวประเมิน 1–5 ก่อนปิด
 * คะแนนจะถูกส่งตอนกด "ปิดหน้าต่าง" หรือ "ดูสถานะใบสมัคร" (ไม่มีปุ่มส่งแยก)
 */
export const ApplicationSuccessModal: React.FC = () => {
  const {
    isSuccessModalOpen,
    closeSuccessModal,
    latestTrackingId,
    currentUser,
    openMyApplications,
    rateApplication
  } = useScholarship();

  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [showRequired, setShowRequired] = useState(false);

  useEffect(() => {
    if (!isSuccessModalOpen) return;
    setRating(0);
    setHoverRating(0);
    setComment('');
    setShowRequired(false);
  }, [isSuccessModalOpen]);

  if (!isSuccessModalOpen) return null;

  const shownRating = hoverRating || rating;

  /** ส่งคะแนน (ทำงานต่อเบื้องหลัง) แล้วปิดป๊อปอัพ */
  const finish = (openStatus: boolean) => {
    if (!rating) {
      setShowRequired(true);
      return;
    }
    if (latestTrackingId) {
      void rateApplication(latestTrackingId, rating, comment);
    }
    closeSuccessModal();
    if (openStatus) openMyApplications();
  };

  return (
    <div className="modal-backdrop open">
      <div className="modal-card" style={{ maxWidth: 580, textAlign: 'center' }}>
        <div className="modal-header" style={{ justifyContent: 'center', border: 'none', paddingBottom: 0 }}>
          <div style={{
            width: 60,
            height: 60,
            background: 'var(--success-bg)',
            border: '2px solid var(--success-border)',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--success)',
            fontSize: 28,
            margin: '0 auto'
          }}>
            ✓
          </div>
        </div>

        <div className="modal-body">
          <h3 style={{ color: 'var(--navy-900)', fontSize: '1.4rem', marginBottom: 8 }}>
            ยื่นใบสมัครสำเร็จเรียบร้อย!
          </h3>
          <p style={{ color: 'var(--navy-600)', fontSize: '0.95rem', marginBottom: 20 }}>
            ระบบได้รับข้อมูลการสมัครของท่านแล้ว ตรวจสอบสถานะได้ที่เมนู "ใบสมัครของฉัน"
          </p>

          {/* ประเมินความพึงพอใจ (บังคับให้ดาวก่อนปิด) */}
          <div className={`rating-box${showRequired && !rating ? ' is-required' : ''}`}>
            <div className="rating-title">
              ความพึงพอใจต่อการใช้งานระบบสมัครทุน <span className="student-info-required">*</span>
            </div>
            <div className="rating-subtitle">กรุณาให้คะแนน 1–5 ดาว</div>
            <div
              className="rating-stars"
              role="radiogroup"
              aria-label="คะแนนความพึงพอใจ"
              aria-required="true"
              onMouseLeave={() => setHoverRating(0)}
            >
              {[1, 2, 3, 4, 5].map(star => (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={rating === star}
                  aria-label={`${star} ดาว ${RATING_LABELS[star]}`}
                  className={`rating-star${star <= shownRating ? ' is-on' : ''}`}
                  onMouseEnter={() => setHoverRating(star)}
                  onFocus={() => setHoverRating(star)}
                  onBlur={() => setHoverRating(0)}
                  onClick={() => {
                    setRating(star);
                    setShowRequired(false);
                  }}
                >
                  ★
                </button>
              ))}
            </div>
            <div className="rating-caption">
              {shownRating ? RATING_LABELS[shownRating] : 'แตะดาวเพื่อให้คะแนน'}
            </div>

            {showRequired && !rating && (
              <div className="rating-required-msg" role="alert">
                กรุณาให้คะแนนก่อนปิดหน้าต่าง
              </div>
            )}

            {rating > 0 && (
              <>
                <textarea
                  className="form-input-light rating-comment"
                  value={comment}
                  onChange={e => setComment(e.target.value.slice(0, MAX_COMMENT))}
                  placeholder="ข้อเสนอแนะเพิ่มเติม (ไม่บังคับ)"
                  rows={3}
                  aria-label="ข้อเสนอแนะเพิ่มเติม"
                />
                <div className="rating-comment-count">{comment.length}/{MAX_COMMENT}</div>
              </>
            )}
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'center', gap: 10 }}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => finish(false)}
            aria-disabled={!rating}
            style={!rating ? { opacity: 0.55 } : undefined}
          >
            ปิดหน้าต่าง
          </button>
          {currentUser?.role === 'student' && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => finish(true)}
              aria-disabled={!rating}
              style={!rating ? { opacity: 0.55 } : undefined}
            >
              ดูสถานะใบสมัคร
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
