import MyForm from '#shared/MyForm';
import { useId } from 'react';
import { Box, FormField, RadioButtonGroup, Text, TextArea } from 'grommet';

const emptyReview = { grade: '', comment: '' };

export const ReviewForm = ({ onSubmit }) => {
  const ratingId = useId();
  const scaleId = `${ratingId}-scale`;
  return (
    <MyForm
      initialValue={emptyReview}
      onSubmit={onSubmit}
      resetOnSubmit
      primaryLabel="Dar feedback"
    >
      <FormField label="Puntuación" name="grade" required>
        <Box pad="small" gap="small">
          <RadioButtonGroup
            id={ratingId}
            name="grade"
            aria-label="Puntuación"
            aria-describedby={scaleId}
            aria-required="true"
            options={['1', '2', '3', '4', '5']}
            direction="row"
            gap="small"
            wrap
          />
          <Box id={scaleId} direction="row" justify="between" wrap gap="xsmall">
            <Text size="small">1 — Mucho para mejorar</Text>
            <Text size="small">5 — Me encantó</Text>
          </Box>
        </Box>
      </FormField>
      <FormField
        label="Comentario"
        required={false}
        style={{ fontFamily: 'monospace' }}
        placeholder="Deja un comentarío"
        name="comment"
        component={(props) => <TextArea {...props} />}
      />
    </MyForm>
  );
};
