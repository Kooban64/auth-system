import { Spinner } from '@radix-ui/themes';

interface LoadingProps {
  size?: '1' | '2' | '3';
  text?: string;
}

export const Loading: React.FC<LoadingProps> = ({ size = '2', text = 'Loading...' }) => {
  return (
    <div className="flex flex-col items-center justify-center p-8">
      <Spinner size={size} />
      {text && <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">{text}</p>}
    </div>
  );
};