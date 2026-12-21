"use client";

import { useState, type FormEvent } from "react";

export const BRANCHES = [
  "Computer Science Engineering (CSE)",
  "CSE – Artificial Intelligence & Machine Learning",
  "CSE – Data Science",
  "Artificial Intelligence & Data Science",
  "Information Technology (IT)",
  "Electronics & Communication Engineering (ECE)",
  "Electrical Engineering (EE)",
  "Mechanical Engineering",
  "Civil Engineering",
  "Robotics & Automation",
  "Electronics & Computer Engineering",
  "Cyber Security",
  "Other",
];
export const CITIES = ["Pune", "Bengaluru", "Noida", "Delhi"];
export const COLLEGE_TYPES = ["Government", "Semi-government", "Private", "Deemed"];

export type StudentPreferences = {
  academic_status: string;
  stream: string;
  twelfth_percentage: number | null;
  passing_year: number | null;
  diploma_percentage: number | null;
  entrance_exams: string[];
  jee_main_percentile: number | null;
  mht_cet_percentile: number | null;
  kcet_rank: number | null;
  comedk_rank: number | null;
  other_exam_result: string;
  plans_exam: string;
  branches: string[];
  branch_flexibility: string;
  cities: string[];
  college_types: string[];
  environment: string;
  annual_budget: number | null;
  hostel: string;
  scholarship: string;
  admission_session: string;
  admission_status: string;
};

const YEARS = [2026, 2027, 2028, 2029, 2030];
const EXAMS_BY_CITY: Record<string, string[]> = {
  Pune: ["JEE Main", "MHT-CET"],
  Bengaluru: ["JEE Main", "KCET", "COMEDK UGET"],
  Noida: ["JEE Main"],
  Delhi: ["JEE Main"],
};
const EMPTY: StudentPreferences = {
  academic_status: "", stream: "", twelfth_percentage: null, passing_year: null,
  diploma_percentage: null, entrance_exams: [], jee_main_percentile: null,
  mht_cet_percentile: null, kcet_rank: null, comedk_rank: null,
  other_exam_result: "", plans_exam: "Not decided", branches: [],
  branch_flexibility: "Depends on the college", cities: [], college_types: [],
  environment: "No preference", annual_budget: null, hostel: "Depends on location",
  scholarship: "Maybe", admission_session: "2026–27", admission_status: "Just exploring colleges",
};

const STEP_TITLES = [
  "Academic background",
  "College location and type",
  "Entrance examination",
  "B.Tech specialization",
  "Budget and accommodation",
  "Admission requirements",
];

type Props = { loading: boolean; onSubmit: (event: FormEvent<HTMLFormElement>, preferences: StudentPreferences) => void };

export default function StudentPreferencesForm({ loading, onSubmit }: Props) {
  const [form, setForm] = useState(EMPTY);
  const [step, setStep] = useState(0);
  const update = <K extends keyof StudentPreferences>(key: K, value: StudentPreferences[K]) => setForm(current => ({ ...current, [key]: value }));
  const toggle = (key: "entrance_exams" | "branches" | "cities" | "college_types", value: string) => {
    const current = form[key];
    update(key, (current.includes(value) ? current.filter(item => item !== value) : [...current, value]) as StudentPreferences[typeof key]);
  };
  const relevantExams = Array.from(new Set(form.cities.flatMap(city => EXAMS_BY_CITY[city] ?? [])));
  const canContinue = step === 0
    ? Boolean(form.academic_status)
    : step === 1
      ? form.cities.length > 0
      : step === 3
        ? form.branches.length > 0
        : true;

  return <form className="preference-card student-form" onSubmit={event => onSubmit(event, form)}>
    <div className="card-topline"><span>COLLEGE FINDER</span></div>
    <nav className="student-step-roadmap" aria-label="College Finder steps">
      <ol>
        {STEP_TITLES.map((title, index) => <li key={title} className={index === step ? "is-current" : index < step ? "is-complete" : ""} aria-current={index === step ? "step" : undefined} aria-label={`Step ${index + 1}: ${title}`}>
          <span aria-hidden="true">{index + 1}</span>
        </li>)}
      </ol>
    </nav>
    <fieldset disabled={step !== 0} hidden={step !== 0}><legend>Academic background</legend>
      <label className="field-label" htmlFor="academic-status">Current academic status *</label>
      <select id="academic-status" required value={form.academic_status} onChange={e => update("academic_status", e.target.value)}><option value="">Select status</option>{["12th Appearing", "12th Passed", "Diploma Holder", "Other"].map(x => <option key={x}>{x}</option>)}</select>
      <label className="field-label" htmlFor="stream">12th stream</label>
      <select id="stream" value={form.stream} onChange={e => update("stream", e.target.value)}><option value="">Select stream</option>{["Science (Physics, Chemistry, Mathematics)", "Science (Physics, Chemistry, Biology)", "PCMB", "Other"].map(x => <option key={x}>{x}</option>)}</select>
      <div className="student-fields-two"><label className="field-label">12th percentage / expected %<input type="number" min="0" max="100" step="0.01" value={form.twelfth_percentage ?? ""} onChange={e => update("twelfth_percentage", e.target.value ? Number(e.target.value) : null)} /></label><label className="field-label">Passing year<select value={form.passing_year ?? ""} onChange={e => update("passing_year", e.target.value ? Number(e.target.value) : null)}><option value="">Select year</option>{YEARS.map(y => <option key={y}>{y}</option>)}</select></label></div>
      {form.academic_status === "Diploma Holder" && <label className="field-label">Diploma percentage<input type="number" min="0" max="100" step="0.01" value={form.diploma_percentage ?? ""} onChange={e => update("diploma_percentage", e.target.value ? Number(e.target.value) : null)} /></label>}
    </fieldset>

    <fieldset disabled={step !== 1} hidden={step !== 1}><legend>College location and type *</legend><div className="chips">{CITIES.map(city => <button type="button" key={city} className={`chip ${form.cities.includes(city) ? "selected" : ""}`} onClick={() => toggle("cities", city)}>{form.cities.includes(city) ? "✓ " : ""}{city}</button>)}</div><p className="form-hint">The catalog is limited to these four cities. Noida includes institutions listed in Gautam Buddha Nagar.</p>
      <label className="field-label">College type — select all that fit</label><div className="chips">{COLLEGE_TYPES.map(type => <button type="button" key={type} className={`chip ${form.college_types.includes(type) ? "selected" : ""}`} onClick={() => toggle("college_types", type)}>{form.college_types.includes(type) ? "✓ " : ""}{type}</button>)}</div><p className="form-hint">Leave all types unselected to include every type.</p>
      <label className="field-label">Preferred college environment<select value={form.environment} onChange={e => update("environment", e.target.value)}>{["Metro City", "Tier 2 / Developing City", "No preference"].map(x => <option key={x}>{x}</option>)}</select></label>
    </fieldset>

    <fieldset disabled={step !== 2} hidden={step !== 2}><legend>Entrance examination</legend><p className="form-hint">JEE Main is the all-India option. MHT-CET and KCET seat routes have state-specific eligibility; COMEDK is used by participating Karnataka private colleges. Always check each college’s current rules.</p>
      <div className="chips">{relevantExams.map(exam => <button type="button" key={exam} className={`chip ${form.entrance_exams.includes(exam) ? "selected" : ""}`} onClick={() => toggle("entrance_exams", exam)}>{form.entrance_exams.includes(exam) ? "✓ " : ""}{exam}</button>)}{["Other", "None"].map(exam => <button type="button" key={exam} className={`chip ${form.entrance_exams.includes(exam) ? "selected" : ""}`} onClick={() => toggle("entrance_exams", exam)}>{form.entrance_exams.includes(exam) ? "✓ " : ""}{exam}</button>)}</div>
      <div className="student-fields-two">{form.entrance_exams.includes("JEE Main") && <label className="field-label">JEE Main percentile<input type="number" min="0" max="100" step="0.001" value={form.jee_main_percentile ?? ""} onChange={e => update("jee_main_percentile", e.target.value ? Number(e.target.value) : null)} /></label>}{form.entrance_exams.includes("MHT-CET") && <label className="field-label">MHT-CET percentile<input type="number" min="0" max="100" step="0.001" value={form.mht_cet_percentile ?? ""} onChange={e => update("mht_cet_percentile", e.target.value ? Number(e.target.value) : null)} /></label>}{form.entrance_exams.includes("KCET") && <label className="field-label">KCET rank (if available)<input type="number" min="1" value={form.kcet_rank ?? ""} onChange={e => update("kcet_rank", e.target.value ? Number(e.target.value) : null)} /></label>}{form.entrance_exams.includes("COMEDK UGET") && <label className="field-label">COMEDK rank (if available)<input type="number" min="1" value={form.comedk_rank ?? ""} onChange={e => update("comedk_rank", e.target.value ? Number(e.target.value) : null)} /></label>}</div>
      {form.entrance_exams.includes("Other") && <label className="field-label">Other exam score / rank<input value={form.other_exam_result} onChange={e => update("other_exam_result", e.target.value)} placeholder="Exam and score or rank" /></label>}
      <label className="field-label" htmlFor="plans-exam">Planning to appear for an entrance exam?</label><select id="plans-exam" value={form.plans_exam} onChange={e => update("plans_exam", e.target.value)}>{["Yes", "No", "Not decided"].map(x => <option key={x}>{x}</option>)}</select>
    </fieldset>

    <fieldset disabled={step !== 3} hidden={step !== 3}><legend>B.Tech specialization *</legend><div className="chips">{BRANCHES.map(branch => <button type="button" key={branch} className={`chip ${form.branches.includes(branch) ? "selected" : ""}`} onClick={() => toggle("branches", branch)}>{form.branches.includes(branch) ? "✓ " : ""}{branch}</button>)}</div><label className="field-label">Flexibility with other branches<select value={form.branch_flexibility} onChange={e => update("branch_flexibility", e.target.value)}>{["Yes, open to other branches", "No, only preferred branches", "Depends on the college"].map(x => <option key={x}>{x}</option>)}</select></label></fieldset>

    <fieldset disabled={step !== 4} hidden={step !== 4}><legend>Budget and accommodation</legend><label className="field-label">Annual tuition budget<select value={form.annual_budget ?? ""} onChange={e => update("annual_budget", e.target.value ? Number(e.target.value) : null)}><option value="">Flexible / no limit</option><option value="100000">Below ₹1 lakh</option><option value="200000">₹1–2 lakhs</option><option value="300000">₹2–3 lakhs</option><option value="500000">₹3–5 lakhs</option><option value="800000">₹5–8 lakhs</option><option value="2000000">Above ₹8 lakhs</option></select></label>
      <label className="field-label">Hostel accommodation<select value={form.hostel} onChange={e => update("hostel", e.target.value)}>{["Required", "Not Required", "Depends on location"].map(x => <option key={x}>{x}</option>)}</select></label><label className="field-label">Interested in scholarships?<select value={form.scholarship} onChange={e => update("scholarship", e.target.value)}>{["Yes", "No", "Maybe"].map(x => <option key={x}>{x}</option>)}</select></label></fieldset>

    <fieldset disabled={step !== 5} hidden={step !== 5}><legend>Admission requirements</legend><label className="field-label">Admission session *<select required value={form.admission_session} onChange={e => update("admission_session", e.target.value)}>{["2026–27", "2027–28", "Later"].map(x => <option key={x}>{x}</option>)}</select></label><label className="field-label">Current admission status<select value={form.admission_status} onChange={e => update("admission_status", e.target.value)}>{["Just exploring colleges", "Shortlisting colleges", "Already applied to colleges", "Received admission offers", "Looking for immediate admission"].map(x => <option key={x}>{x}</option>)}</select></label></fieldset>

    <div className="student-form-step-actions">
      {step > 0 && <button className="student-step-back" type="button" onClick={() => setStep(current => current - 1)} disabled={loading}>Back</button>}
      {step < STEP_TITLES.length - 1
        ? <button className="button button-dark" type="button" onClick={() => setStep(current => current + 1)} disabled={!canContinue || loading}>Continue <span>→</span></button>
        : <button className="button button-orange submit-button" type="submit" disabled={loading || !form.academic_status || form.branches.length === 0 || form.cities.length === 0}>{loading ? "Finding your matches…" : "Generate my college matches"}<span>↗</span></button>}
    </div>
  </form>;
}
