import { TextInput, type TextInputProps } from 'react-native';

import { TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function AuthTextField(props: TextInputProps) {
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.textTertiary}
      {...props}
      style={[TextFieldStyle, inputColors(theme), props.style]}
    />
  );
}
