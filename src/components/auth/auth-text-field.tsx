import { TextInput, type TextInputProps } from 'react-native';

import { TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function AuthTextField(props: TextInputProps) {
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor="#8A8A8E"
      {...props}
      style={[TextFieldStyle, inputColors(theme), props.style]}
    />
  );
}
