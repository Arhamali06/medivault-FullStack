import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../../../components/patient/icons/Icon';
import { Dropdown } from '../../../components/patient/ui/Dropdown';
import { VerificationBadge } from '../../../components/patient/ui/VerificationBadge';
import { useApp } from '../../../context/AppStore';
import { PATIENT_ROUTES } from '../../../routes/paths';
import { doctorPhoto } from '../../../utils/doctorPhoto';
import './FindDoctorsPage.css';

const ANY_SPECIALTY = 'All Specializations';
const ANY_HOSPITAL = 'Any Hospital';
const ANY_DAY = 'Any Availability';

const choices = (any: string, label: string, values: string[]) => [
  { label, value: any },
  ...[...new Set(values)].map((value) => ({ label: value, value })),
];

export default function FindDoctorsPage() {
  const {
    doctors: everyone,
    savedDoctorIds: saved,
    toggleSavedDoctor,
    openModal,
    notify,
  } = useApp();
  const doctors = useMemo(() => everyone.filter((doctor) => doctor.listed), [everyone]);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [specialty, setSpecialty] = useState(ANY_SPECIALTY);
  const [hospital, setHospital] = useState(ANY_HOSPITAL);
  const [availability, setAvailability] = useState(ANY_DAY);
  const [sort, setSort] = useState('rating');

  useEffect(() => {
    setQuery(params.get('q') ?? '');
  }, [params]);
  const shown = useMemo(() => {
    const term = query.trim().toLowerCase();
    return doctors
      .filter(
        (doctor) =>
          !term ||
          `${doctor.name} ${doctor.specialty} ${doctor.hospital} ${doctor.qualifications}`
            .toLowerCase()
            .includes(term),
      )
      .filter((doctor) => specialty === ANY_SPECIALTY || doctor.specialty === specialty)
      .filter((doctor) => hospital === ANY_HOSPITAL || doctor.hospital === hospital)
      .filter((doctor) => availability === ANY_DAY || doctor.availability === availability)
      .sort((a, b) =>
        sort === 'fee'
          ? (a.fee ?? Number.POSITIVE_INFINITY) - (b.fee ?? Number.POSITIVE_INFINITY)
          : b.rating - a.rating,
      );
  }, [doctors, query, specialty, hospital, availability, sort]);
  const filtered = Boolean(
    query || specialty !== ANY_SPECIALTY || hospital !== ANY_HOSPITAL || availability !== ANY_DAY,
  );

  const updateQuery = (value: string) => {
    setQuery(value);
    if (value) setParams({ q: value }, { replace: true });
    else setParams({}, { replace: true });
  };
  const clearFilters = () => {
    setQuery('');
    setSpecialty(ANY_SPECIALTY);
    setHospital(ANY_HOSPITAL);
    setAvailability(ANY_DAY);
    setParams({}, { replace: true });
  };

  return (
    <>
      <section className="card tools">
        <label className="tool tool-search">
          <Icon name="search" />
          <input
            type="search"
            aria-label="Search by name, specialization, or hospital"
            placeholder="Search name, specialization or hospital"
            value={query}
            onChange={(event) => updateQuery(event.target.value)}
          />
        </label>
        <div className="tool">
          <Icon name="steth" />
          <Dropdown
            ariaLabel="Specialization"
            value={specialty}
            options={choices(
              ANY_SPECIALTY,
              'All specializations',
              doctors.map((doctor) => doctor.specialty),
            )}
            onChange={setSpecialty}
          />
        </div>
        <div className="tool">
          <Icon name="bld" />
          <Dropdown
            ariaLabel="Hospital or clinic"
            value={hospital}
            options={choices(
              ANY_HOSPITAL,
              'Any hospital',
              doctors.map((doctor) => doctor.hospital),
            )}
            onChange={setHospital}
          />
        </div>
        <div className="tool">
          <Icon name="cal" />
          <Dropdown
            ariaLabel="Availability"
            value={availability}
            options={choices(
              ANY_DAY,
              'Any day',
              doctors.map((doctor) => doctor.availability),
            )}
            onChange={setAvailability}
          />
        </div>
      </section>

      <div className="page-head">
        <h2 aria-live="polite">
          {shown.length} {shown.length === 1 ? 'doctor' : 'doctors'}
        </h2>
        {filtered && (
          <button type="button" className="page-link doctors-clear" onClick={clearFilters}>
            Clear filters
          </button>
        )}
        <div className="doctors-sort">
          Sort by
          <Dropdown
            className="dropdown-compact"
            ariaLabel="Sort by"
            value={sort}
            options={[
              { label: 'Rating', value: 'rating' },
              { label: 'Lowest fee', value: 'fee' },
            ]}
            onChange={setSort}
          />
        </div>
      </div>

      {shown.length ? (
        <ul className="doctors">
          {shown.map((doctor, index) => {
            const isSaved = saved.includes(doctor.id);
            return (
              <li
                key={doctor.id}
                className="card doctor"
                style={{ '--n': Math.min(index, 8) } as CSSProperties}
              >
                <button
                  type="button"
                  className="doctor-save"
                  aria-label={isSaved ? 'Remove saved doctor' : 'Save doctor'}
                  aria-pressed={isSaved}
                  onClick={async () => {
                    notify(
                      (await toggleSavedDoctor(doctor.id)) ??
                        (isSaved ? 'Doctor removed from saved list.' : 'Doctor saved.'),
                    );
                  }}
                >
                  <Icon name="bkm" />
                </button>
                <header>
                  <img src={doctorPhoto(doctor)} alt="" />
                  <div>
                    <h3>{doctor.name}</h3>
                    <p>{doctor.specialty}</p>
                    <VerificationBadge status={doctor.verification} />
                  </div>
                </header>
                <ul className="doctor-facts">
                  {doctor.hospital && (
                    <li>
                      <Icon name="bld" /> {doctor.hospital}
                    </li>
                  )}
                  <li>
                    <Icon name="case" />{' '}
                    {[doctor.qualifications, `${doctor.experience} years of experience`]
                      .filter(Boolean)
                      .join(', ')}
                  </li>
                  <li>
                    <Icon name="heart" />{' '}
                    {doctor.reviews
                      ? `${doctor.rating} out of 5 (${doctor.reviews} ${doctor.reviews === 1 ? 'review' : 'reviews'})`
                      : 'New on MediVault'}
                  </li>
                </ul>
                <div className="doctor-terms">
                  <span>
                    <small>Fee</small>
                    <b>
                      {doctor.fee === null ? 'Not listed' : `Rs. ${doctor.fee.toLocaleString()}`}
                    </b>
                  </span>
                  <span>
                    <small>Next free day</small>
                    <b>{doctor.availability}</b>
                  </span>
                </div>
                <div className="doctor-actions">
                  <button
                    type="button"
                    className="page-btn"
                    onClick={() => openModal({ kind: 'doctor', id: doctor.id })}
                  >
                    Profile
                  </button>
                  <button
                    type="button"
                    className="page-btn is-main"
                    onClick={() =>
                      navigate(
                        `${PATIENT_ROUTES.appointments}?doctor=${encodeURIComponent(doctor.id)}&booking=1`,
                      )
                    }
                  >
                    Book a visit <Icon name="arr" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="page-empty">
          {doctors.length
            ? 'No doctors match these filters.'
            : 'No doctor can be booked yet. Please look again later.'}
        </p>
      )}
    </>
  );
}
