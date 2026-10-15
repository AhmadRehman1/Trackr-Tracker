import { UNIVERSITIES, sameUniversity } from "../lib/universities.js";

/** Your university: the list, plus any saved name it doesn't have. */
export default function UniversitySelect({ id, name, value, onChange, defaultValue }) {
  const current = value ?? defaultValue ?? "";
  const known = UNIVERSITIES.find((u) => sameUniversity(u, current));
  const options = current && !known ? [current, ...UNIVERSITIES] : UNIVERSITIES;
  const props = onChange ? { value: known ?? current, onChange: (e) => onChange(e.target.value) } : { defaultValue: known ?? current };
  return (
    <select id={id} name={name} {...props}>
      <option value="">Not chosen</option>
      {options.map((u) => (
        <option key={u} value={u}>
          {u}
        </option>
      ))}
    </select>
  );
}
