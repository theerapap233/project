export type ScholarshipCategory = 
  | 'all'
  | 'academic'
  | 'need'
  | 'work'
  | 'alumni'
  | 'activity';

export type ScholarshipScope = 'all' | 'internal' | 'external';

export type ScholarshipStatus = 'open' | 'closing_soon' | 'closed';

export interface Scholarship {
  id: string;
  title: string;
  scope: 'internal' | 'external'; // 'internal' = ทุนภายใน, 'external' = ทุนภายนอก
  scopeName: string;
  category: Exclude<ScholarshipCategory, 'all'>;
  categoryName: string;
  badgeColor: 'gold' | 'blue' | 'purple' | 'emerald' | 'orange';
  amount: string;
  totalSlots: number;
  remainingSlots: number;
  academicYear: string;
  term: string;
  startDate?: string;
  deadline: string;
  status: ScholarshipStatus;
  minGPAX: number;
  maxFamilyIncome?: number;
  minVolunteerHours?: number;
  targetYears: string[];
  targetMajors: string[];
  description: string;
  requirements: string[];
  documents: string[];
  fundingSource: string;
  pdfUrl?: string;
  pdfName?: string;
  /** true = ซ่อนจากนักศึกษา (ไม่แสดงในหน้าทุนและเลือกสมัครไม่ได้) อาจารย์ยังเห็นในหน้าแอดมิน */
  isHidden?: boolean;
  /** สวิตช์เปิด/ปิดรับของอาจารย์ (is_open ในฐานข้อมูล) */
  manualOpen?: boolean;
  /** เหตุผลของสถานะที่คำนวณจากวันที่ (utils/scholarshipStatus.ts) */
  statusReason?: 'open' | 'closing_soon' | 'manual' | 'not_started' | 'ended';
}
