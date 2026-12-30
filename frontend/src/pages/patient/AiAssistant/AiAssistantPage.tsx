import { useState } from 'react';
import { ChatInput, ChatMessages } from './ChatParts';
import { Icon } from '../../../components/patient/icons/Icon';
import { images } from '../../../assets';
import { useApp } from '../../../context/AppStore';
import { ASSISTANT_PRIVACY } from '../../../services/clinic/assistant';
import { useSession } from '../../../services/clinic/clinicStore';

const HEALTH_TIPS = [
  { title: 'Stay hydrated!', text: 'Drink plenty of water for better overall health.' },
  { title: 'Keep moving', text: 'Regular walking helps you stay active and feel better.' },
  { title: 'Sleep well', text: 'A regular bedtime helps you get enough rest.' },
  { title: 'Eat a balanced diet', text: 'Include fruit and vegetables in your daily meals.' },
];

export default function AiAssistantPage() {
  const { profile, typing } = useApp();
  const { hasAi } = useSession();
  const [tip, setTip] = useState(0);
  return (
    <>
      <section className="g6">
        <div className="card chat">
          <div className="cb">
            <img src={images.robotFull} alt="" />
            <div className="bub">
              <b>Hello, {profile.displayName || profile.fullName}!</b>
              {hasAi
                ? 'Ask me about your records. I answer only from records with an AI summary and from your medical history, and I show where each answer comes from.'
                : 'The assistant is not set up yet.'}
            </div>
          </div>
          <ChatMessages />
          <ChatInput />
          <div className="chips2">
            <button disabled={typing || !hasAi} data-action="ask:Summarize my medical history">
              <Icon name="list" />
              Summarize my medical history
            </button>
            <button disabled={typing || !hasAi} data-action="ask:What do my reports mean?">
              <Icon name="help" />
              What do my reports mean?
            </button>
            <button disabled={typing || !hasAi} data-action="ask:Which medicines do I take?">
              <Icon name="pill" />
              Which medicines do I take?
            </button>
            <button disabled={typing || !hasAi} data-action="ask:What are my allergies?">
              <Icon name="shk" />
              What are my allergies?
            </button>
          </div>
        </div>
        <div>
          <div className="card sq">
            <div className="h">
              <Icon name="bulb" style={{ color: 'var(--teal)' }} />
              <h3>Suggested Questions</h3>
            </div>
            <button disabled={typing || !hasAi} data-action="ask:Summarize my medical history">
              Summarize my medical history
              <Icon name="arr" />
            </button>
            <button disabled={typing || !hasAi} data-action="ask:What do my reports mean?">
              What do my reports mean?
              <Icon name="arr" />
            </button>
            <button disabled={typing || !hasAi} data-action="ask:Show my latest blood test report">
              Show my latest blood test report
              <Icon name="arr" />
            </button>
            <button
              disabled={typing || !hasAi}
              data-action="ask:What are the findings in my reports?"
            >
              What are the findings in my reports?
              <Icon name="arr" />
            </button>
          </div>
          <div className="card ht">
            <div className="h" style={{ marginBottom: '12px' }}>
              <Icon name="leaf" />
              <h3 style={{ fontSize: '20px' }}>Health Tips</h3>
            </div>
            <div className="tip">
              <Icon name="bulb" />
              <div>
                <b>{HEALTH_TIPS[tip].title}</b>
                <small>{HEALTH_TIPS[tip].text}</small>
              </div>
            </div>
            <div className="dts">
              {HEALTH_TIPS.map((item, index) => (
                <button
                  key={item.title}
                  type="button"
                  aria-label={`Show health tip ${index + 1}: ${item.title}`}
                  aria-pressed={index === tip}
                  onClick={() => setTip(index)}
                />
              ))}
            </div>
          </div>
          <div className="ds">
            <Icon name="shk" />
            <div>
              <b>Your chat is not saved</b>
              <small>{ASSISTANT_PRIVACY} The chat is gone when you close or reload the page.</small>
            </div>
          </div>
        </div>
      </section>
      <p className="medical-disclaimer">
        Informational only. The assistant is an AI and can be wrong or miss something. It is not a
        substitute for advice from a qualified healthcare professional. In an emergency, call 1122.
      </p>
    </>
  );
}
