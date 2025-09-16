'use server';

import { describeNearbyObjects } from '@/ai/flows/describe-nearby-objects';
import { prioritizeAudibleOutput } from '@/ai/flows/prioritize-audible-output';
import { z } from 'zod';

const processImageSchema = z.object({
  photoDataUri: z.string().startsWith('data:'),
});

const distanceToNumber = (distance: string): number => {
    switch (distance.toLowerCase()) {
        case 'close':
            return 1;
        case 'medium':
            return 5;
        case 'far':
            return 10;
        default:
            return 10;
    }
}

export async function processImage(input: { photoDataUri: string }) {
  const validatedInput = processImageSchema.safeParse(input);

  if (!validatedInput.success) {
    return { error: 'Invalid input: Photo data URI is required.' };
  }

  try {
    const result = await describeNearbyObjects(validatedInput.data);
    
    let priorityResult;
    if (result.objects && result.objects.length > 0) {
      const priorityInput = {
        detectedObjects: result.objects.map(obj => ({
          label: obj.name,
          distance: distanceToNumber(obj.distance),
          isObstacle: obj.isObstacle,
        }))
      };
      priorityResult = await prioritizeAudibleOutput(priorityInput);
    }
    
    return { 
      audioDataUri: result.audioDataUri,
      kannadaAudioDataUri: result.kannadaAudioDataUri,
      text: result.text,
      summary: result.summary,
      objects: result.objects,
      prioritizedObjects: priorityResult?.audibleObjects
    };
  } catch (e) {
    console.error(e);
    return { error: 'Failed to process image due to a server error.' };
  }
}
