"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import Select from "react-select";
import { useState } from "react";
import { WEBB_SELECT_STYLES } from "./WebBProvinceSelect";

export type WebBSelectOption = {
  value: string;
  label: string;
};

type WebBSelectProps = {
  options: WebBSelectOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  onBlur?: () => void;
  errorMessageId?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  name?: string;
  inputId?: string;
  required?: boolean;
  isClearable?: boolean;
};

export default function WebBSelect({
  options,
  value,
  defaultValue,
  onChange,
  onBlur,
  errorMessageId,
  placeholder = "เลือก...",
  disabled = false,
  className,
  name,
  inputId,
  required = false,
  isClearable = false,
}: WebBSelectProps) {
  const [internalValue, setInternalValue] = useState(defaultValue ?? "");

  if (useInputsChanged(defaultValue)) {
    if (defaultValue !== undefined) {
      setInternalValue(defaultValue);
    }
  }

  const currentValue = value !== undefined ? value : internalValue;
  const currentOption = options.find((opt) => opt.value === currentValue) || null;

  return (
    <Select<WebBSelectOption, false>
      inputId={inputId}
      instanceId={inputId}
      name={name}
      className={`wb-searchable-select ${className || ""}${errorMessageId ? " wb-select-invalid" : ""}`.trim()}
      classNamePrefix="wb-select"
      aria-invalid={errorMessageId ? true : undefined}
      aria-errormessage={errorMessageId}
      options={options}
      value={currentOption}
      onChange={(option) => {
        const next = option?.value ?? "";
        setInternalValue(next);
        onChange?.(next);
      }}
      onBlur={onBlur}
      placeholder={placeholder}
      noOptionsMessage={() => "ไม่พบข้อมูล"}
      isDisabled={disabled}
      isSearchable
      isClearable={isClearable}
      required={required}
      styles={WEBB_SELECT_STYLES as never}
    />
  );
}

