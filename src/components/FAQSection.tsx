import React from 'react';
import { ChevronDown, CircleHelp } from 'lucide-react';
import { useScholarship } from '../context/ScholarshipContext';

export const FAQSection: React.FC = () => {
  const { faqs } = useScholarship();

  if (faqs.length === 0) return null;

  return (
    <section className="section faq-section" id="faq">
      <div className="container">
        <div className="section-header">
          <span className="section-tag-minimal">FAQ</span>
          <h2 className="section-title">คำถามที่พบบ่อย</h2>
          <p className="faq-section-subtitle">รวมคำตอบเกี่ยวกับการสมัครทุนการศึกษา</p>
        </div>

        <div className="faq-list">
          {faqs.map((faq, index) => (
            <details className="faq-item" key={`${faq.question}-${index}`}>
              <summary className="faq-question">
                <span className="faq-question-icon" aria-hidden="true">
                  <CircleHelp size={18} />
                </span>
                <span>{faq.question}</span>
                <ChevronDown className="faq-chevron" size={18} aria-hidden="true" />
              </summary>
              <div className="faq-answer">{faq.answer}</div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
};
