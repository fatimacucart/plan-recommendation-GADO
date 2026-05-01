import { Stack } from 'expo-router';
import React from 'react';

export default function FlowLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        // Keep the (flow) screens in a clean white canvas
        contentStyle: { backgroundColor: '#F7F8FA' },
      }}
    />
  );
}
