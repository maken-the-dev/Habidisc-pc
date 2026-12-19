import React from 'react';
import { View } from 'react-native';

type Props = {
  value: Date;
  mode?: 'date' | 'time' | 'datetime';
  onChange?: (event: { type: string }, date?: Date) => void;
};

function pad(value: number) {
  return String(value).padStart(2, '0');
}

export default function DateTimePicker({ value, mode = 'date', onChange }: Props) {
  const dateValue = `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  const timeValue = `${pad(value.getHours())}:${pad(value.getMinutes())}`;

  return (
    <View style={{ paddingVertical: 8 }}>
      {React.createElement('input', {
        type: mode === 'time' ? 'time' : 'date',
        value: mode === 'time' ? timeValue : dateValue,
        onChange: (event: { target: { value: string } }) => {
          const next = new Date(value);
          if (mode === 'time') {
            const [hours, minutes] = event.target.value.split(':').map(Number);
            next.setHours(hours || 0, minutes || 0, 0, 0);
          } else {
            const [year, month, day] = event.target.value.split('-').map(Number);
            next.setFullYear(year, (month || 1) - 1, day || 1);
          }
          onChange?.({ type: 'set' }, next);
        },
        style: {
          fontSize: 16,
          padding: 8,
          borderRadius: 8,
          border: '1px solid #d6d3cd',
        },
      })}
    </View>
  );
}
