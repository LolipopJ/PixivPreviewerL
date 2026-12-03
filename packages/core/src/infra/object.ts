export const convertObjectKeysFromSnakeToCamel = <T = Record<string, unknown>>(
  obj: T
) => {
  function snakeToCamel(snake: string) {
    return snake.replace(/_([a-z])/g, (result) => result[1].toUpperCase());
  }

  const newResponse = {} as T;
  for (const key in obj) {
    newResponse[snakeToCamel(key) as keyof T] = obj[key as keyof T];
  }

  return newResponse;
};
