import React, { useState, ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';


interface LanguageSelectorProps {
  onChange: (language: string) => void;
}

export default function LanguageSelector({ onChange }: LanguageSelectorProps) {
  const { i18n } = useTranslation();
  const [language, setLanguage] = useState(i18n.resolvedLanguage);

  const handleChange = async (e: ChangeEvent<HTMLSelectElement>) => {
    const { value: selectedLanguage } = e.target;
    setLanguage(selectedLanguage);
    i18n.changeLanguage(selectedLanguage);
    onChange(selectedLanguage);
  };

  return (
    <select id="language-selector" onChange={handleChange} value={language}>
      <option value="en">EN</option>
      <option value="fr">FR</option>
    </select>
  );
}
