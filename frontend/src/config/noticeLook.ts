import type { IconName } from '../components/patient/icons/iconNames';
import type { AdminTopic, NoticeTopic } from '../types/clinic';

/** Icon and color of a notification. The colors are those of the types of records. */
interface Look {
  icon: IconName;
  kind: string;
}

export const TOPIC_LOOK: Record<NoticeTopic, Look> = {
  appointment: { icon: 'cal', kind: '' },
  record: { icon: 'file', kind: 'Reports' },
  assistant: { icon: 'spark', kind: 'Prescriptions' },
};

export const NOTICE_LOOK: Record<AdminTopic, Look> = {
  verification: { icon: 'steth', kind: 'Discharge Summaries' },
  user: { icon: 'user', kind: 'Reports' },
  security: { icon: 'lock', kind: 'Blood Tests' },
  platform: { icon: 'info', kind: '' },
};
