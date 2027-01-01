import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { DoctorRoute } from '../../../config/doctorNavigation';
import { TOPIC_LOOK } from '../../../config/noticeLook';
import { useDoctor } from '../../../context/DoctorStore';
import { useDoctorLogout } from '../../../hooks/useDoctorLogout';
import { DOCTOR_ROUTES } from '../../../routes/paths';
import { NotificationPanel } from '../../common/NotificationPanel';
import { Icon } from '../../patient/icons/Icon';
import { HeaderLogo } from '../../patient/layout/HeaderLogo';
import { DoctorPhoto, PatientAvatar } from '../ui/Avatars';

interface DoctorHeaderProps {
  route: DoctorRoute;
  onMenuClick: () => void;
}

type Panel = 'search' | 'notifications' | 'user';

export function DoctorHeader({ route, onMenuClick }: DoctorHeaderProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const {
    patients,
    records,
    patientById,
    profile,
    notifications,
    requests,
    markNotificationRead,
    markAllNotificationsRead,
    openModal,
  } = useDoctor();
  const requestLogout = useDoctorLogout();
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState<Panel | null>(null);
  const unread = notifications.filter((item) => !item.read).length;

  useEffect(() => {
    setPanel(null);
    setQuery('');
  }, [pathname]);

  // Close the open panel on Escape or on a press anywhere outside it.
  useEffect(() => {
    if (!panel) return;
    const onPointerDown = (event: PointerEvent) => {
      const inside =
        event.target instanceof Element && event.target.closest(`[data-panel="${panel}"]`);
      if (!inside) setPanel(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPanel(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [panel]);

  const toggle = (name: Panel) => setPanel((current) => (current === name ? null : name));
  const term = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (!term) return [];
    const people = patients
      .filter((patient) =>
        `${patient.name} ${patient.pid} ${patient.conditions.join(' ')}`
          .toLowerCase()
          .includes(term),
      )
      .slice(0, 4)
      .map((patient) => ({
        key: patient.id,
        patient,
        recordId: '',
        label: patient.name,
        meta: patient.pid,
      }));
    const files = records
      .flatMap((record) => {
        const patient = patientById(record.patientId);
        return patient &&
          `${record.title} ${record.category} ${patient.name}`.toLowerCase().includes(term)
          ? [
              {
                key: record.id,
                patient,
                recordId: record.id,
                label: record.title,
                meta: patient.name,
              },
            ]
          : [];
      })
      .slice(0, 7 - people.length);
    return [...people, ...files];
  }, [term, patients, records, patientById]);

  const select = (result: (typeof results)[number]) => {
    setPanel(null);
    setQuery('');
    const page = result.recordId ? DOCTOR_ROUTES.records : DOCTOR_ROUTES.patients;
    navigate(`${page}?patient=${encodeURIComponent(result.patient.id)}`);
    if (result.recordId) openModal({ kind: 'record', id: result.recordId });
  };

  const openNotification = (id: string) => {
    markNotificationRead(id);
    const item = notifications.find((entry) => entry.id === id);
    const request = requests.find((entry) => entry.id === item?.requestId);
    if (!request && item?.topic !== 'appointment') return;
    setPanel(null);
    navigate(
      request
        ? `${DOCTOR_ROUTES.records}?patient=${encodeURIComponent(request.patientId)}`
        : DOCTOR_ROUTES.appointments,
    );
  };

  return (
    <header className="top">
      <button className="menu-btn" type="button" aria-label="Open menu" onClick={onMenuClick}>
        <Icon name="menu" />
      </button>
      <HeaderLogo home={DOCTOR_ROUTES.home} />

      <div className="ttl">
        Dashboard
        <h1>{route.label}</h1>
        {route.subtitle && <p>{route.subtitle}</p>}
      </div>

      <label className="search" data-panel="search">
        <Icon name="search" />
        <input
          aria-label="Search patients and records"
          placeholder="Search patients, records..."
          value={query}
          onFocus={() => setPanel('search')}
          onChange={(event) => {
            setQuery(event.target.value);
            setPanel('search');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && results[0]) select(results[0]);
          }}
        />
        {panel === 'search' && term && (
          <div className="search-popover">
            {results.map((result) => (
              <button
                type="button"
                key={result.key}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => select(result)}
              >
                {result.recordId ? (
                  <Icon name="file" />
                ) : (
                  <PatientAvatar patient={result.patient} size={32} />
                )}
                <span>
                  <b>{result.label}</b>
                  <small>{result.meta}</small>
                </span>
              </button>
            ))}
            {!results.length && <p>No matching patients or records.</p>}
          </div>
        )}
      </label>

      <div className="notification-wrap" data-panel="notifications">
        <button
          className="bell"
          type="button"
          aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
          aria-expanded={panel === 'notifications'}
          onClick={() => toggle('notifications')}
        >
          <Icon name="bellp" />
          {unread > 0 && <i className="d-badge">{unread > 9 ? '9+' : unread}</i>}
        </button>
        {panel === 'notifications' && (
          <NotificationPanel
            notices={notifications.map((item) => ({ ...item, ...TOPIC_LOOK[item.topic] }))}
            onOpen={openNotification}
            onReadAll={markAllNotificationsRead}
          />
        )}
      </div>

      <div className="user-wrap" data-panel="user">
        <button
          className="user"
          type="button"
          aria-label="Account menu"
          aria-expanded={panel === 'user'}
          onClick={() => toggle('user')}
        >
          <DoctorPhoto size={44} />
          <span className="user-name">
            <b>{profile.displayName || profile.name}</b>
            <small>{profile.specialty}</small>
          </span>
          <Icon name="down" style={{ width: 16, marginLeft: 8 }} />
        </button>
        {panel === 'user' && (
          <div className="user-menu">
            <button
              type="button"
              onClick={() => {
                setPanel(null);
                navigate(DOCTOR_ROUTES.settings);
              }}
            >
              <Icon name="gear" /> Settings
            </button>
            <button
              type="button"
              onClick={() => {
                setPanel(null);
                requestLogout();
              }}
            >
              <Icon name="out" /> Log out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
