import "./InputField.css";

function InputField({
  label,
  description,
  placeholder,
  value,
  onChange,
  type = "text",
  inputMode,
  name,
  onEnter,
  error,
  prefix,
}) {
  const handleKeyDown = (e) => {
    if (e.key === "Enter" && typeof onEnter === "function") {
      onEnter(e);
    }
  };
  const input = (
    <input
      id={name}
      name={name}
      type={type}
      inputMode={inputMode}
      className={`input-box${error ? " input-error" : ""}${prefix ? " input-box--prefixed" : ""}`}
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      onKeyDown={handleKeyDown}
      aria-invalid={!!error}
      aria-describedby={error ? `${name}-error` : undefined}
    />
  );
  return (
    <div className={`input-field${error ? " error" : ""}`}>
      <label htmlFor={name} className="input-label">
        {label}
      </label>
      {prefix ? (
        <div className="input-prefix-wrap">
          <span className="input-prefix" aria-hidden="true">
            {prefix}
          </span>
          {input}
        </div>
      ) : (
        input
      )}
      {description && <div className="input-description">{description}</div>}
      {error && (
        <div className="input-error-message" id={`${name}-error`}>
          {error}
        </div>
      )}
    </div>
  );
}

export default InputField;
