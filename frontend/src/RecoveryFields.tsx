const durations = [1, 2, 4, 6, 8, 12];

export function ProcedureFields({ disabled }: { disabled: boolean }) {
  return (
    <fieldset className="recovery-fields form-grid" disabled={disabled}>
      <legend className="sr-only">Procedure details</legend>
      <label className="field">
        Procedure name
        <input name="recovery_procedure" required maxLength={100} />
      </label>
      <label className="field">
        Procedure date
        <input
          name="recovery_date"
          type="date"
          required
          max={new Date().toISOString().slice(0, 10)}
        />
      </label>
      <label className="field">
        Estimated recovery (optional)
        <select name="recovery_days" defaultValue="">
          <option value="">No estimate</option>
          {durations.map((weeks) => (
            <option key={weeks} value={weeks * 7}>
              {weeks} {weeks === 1 ? "week" : "weeks"}
            </option>
          ))}
        </select>
      </label>
    </fieldset>
  );
}
