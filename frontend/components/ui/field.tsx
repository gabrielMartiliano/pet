type FieldProps = {
  label: string;
  placeholder?: string;
  type?: string;
  options?: string[];
  name?: string;
};

export function Field({
  label,
  placeholder,
  type = "text",
  options,
  name,
}: FieldProps) {
  return (
    <label className="patient-field">
      <span className="patient-label">{label}</span>

      {options ? (
        <select
          name={name}
          className="patient-control"
          defaultValue=""
        >
          <option value="" disabled>
            {placeholder || "Selecione"}
          </option>

          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <input
          name={name}
          type={type}
          placeholder={placeholder}
          className="patient-control"
        />
      )}
    </label>
  );
}