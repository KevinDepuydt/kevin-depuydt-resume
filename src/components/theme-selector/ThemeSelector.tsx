import React, { useState, ChangeEvent } from 'react';
import { axiomeTheme, defaultTheme, AppTheme, ThemeId } from 'styling/theme';

interface ThemeSelectorProps {
  onChange: (theme: AppTheme) => void;
}

export default function ThemeSelector({ onChange }: ThemeSelectorProps) {
  const [themeId, setThemeId] = useState<ThemeId>("default");

  const handleChange = async (e: ChangeEvent<HTMLSelectElement>) => {
    const selectedThemeId = e.target.value as ThemeId;
    setThemeId(selectedThemeId);
    switch (selectedThemeId) {
      case "axiome":
        onChange(axiomeTheme);
        break;
      case "default":
      default:
        onChange(defaultTheme);
        break;
    }
  };

  return (
    <select id="theme-selector" onChange={handleChange} value={themeId}>
      <option value="default">Default</option>
      <option value="axiome">Axiome</option>
    </select>
  );
}
