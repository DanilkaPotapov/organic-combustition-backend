# ЛР3 — Organic Compounds REST API · Потапов Данил ИУ5-54Б

Тема №20: **«Определение формулы органического соединения по продуктам сгорания»**.

ЛР3 продолжает ЛР2, но интерфейс Handlebars больше не используется: лабораторная показывается только через Postman/Insomnia. Backend — NestJS, PostgreSQL, TypeORM, MinIO.

## Методы

Общий префикс — `/api`. В ЛР3 функция `getCurrentUser()` возвращает один объект с id 1. Ветвь ЛР4 заменяет константу сессией в Redis.

| № | Запрос | Параметры | Результат |
|---|---|---|---|
| 1 | GET /organic_compounds | carbonCount в query, необязательный | Опубликованные карточки, isOwner — принадлежность текущему химику |
| 2 | GET /organic_compounds/feed или /organic_compounds/feed/{id} | id необязателен, next=true только с id | Первая, указанная или следующая опубликованная карточка. isLiked = 0 или 1 показывает лайк текущего химика |
| 3 | GET /organic_compounds/draft | Без параметров | Черновик текущего химика |
| 4 | POST /organic_compounds | multipart: name, image, video | 201, только id черновика |
| 5 | PUT /organic_compounds/{id}/publish | shortDescription, carbonCount, hydrogenCount | Опубликованная карточка |
| 6 | DELETE /organic_compounds/{id} | id в пути | 204, логическое удаление своей карточки |
| 7 | POST /organic_compounds/{id}/like | value = 0 или 1 | Снять или поставить лайк |
| 8 | POST /users/register | name, email, password | Созданный пользователь |
| 9 | POST /users/auth | Без полей | 204, заглушка ЛР3 |
| 10 | POST /users/logout | Без полей | 204, заглушка ЛР3 |

Для входных параметров в Postman используется **Body → x-www-form-urlencoded**, для двух файлов — **Body → form-data**. Ответ карточки содержит id, name, shortDescription, imageUrl, videoUrl, carbonCount, hydrogenCount, likeCount, isOwner, isLiked. При создании «Далее» возвращается единственное поле id. Статус и даты хранятся на сервере.

## Таблицы

### `users`

| Поле | Тип | NULLABLE |
|---|---|---|
| `id` | SERIAL PK | нет |
| `name` | VARCHAR(120) | нет |
| `email` | VARCHAR(160) | нет |
| `password_hash` | VARCHAR(64) | нет |

### `organic_compounds`

| Поле | Тип | NULLABLE |
|---|---|---|
| `id` | SERIAL PK | нет |
| `name` | VARCHAR(120) | нет |
| `short_description` | VARCHAR(240) | да |
| `status` | `organic_compound_status` | нет |
| `image_file_name` | VARCHAR(255) | нет |
| `video_file_name` | VARCHAR(255) | нет |
| `carbon_count` | INTEGER | да |
| `hydrogen_count` | INTEGER | да |
| `created_at` | TIMESTAMPTZ | нет |
| `creator_id` | INTEGER FK | нет |
| `formed_at` | TIMESTAMPTZ | да |

### `organic_compound_likes`

| Поле | Тип | NULLABLE |
|---|---|---|
| `id` | SERIAL PK | нет |
| `user_id` | INTEGER FK | нет |
| `organic_compound_id` | INTEGER FK | нет |

Каскадного удаления нет. UNIQUE-ограничений нет. Один draft на пользователя обеспечивается бизнес-логикой сервиса.

## Быстрый запуск

```bash
npm install
npm run media:download
docker compose up -d
npm run migration:run
npm run db:seed
npm run minio:refresh
npm run start:dev
```

API: `http://localhost:3000/api`

Adminer: `http://localhost:8081`

MinIO Console: `http://localhost:9001`

MinIO login/password: `minioadmin` / `minioadmin`

PostgreSQL для Adminer:

- System: PostgreSQL
- Server: `postgres`
- Username: `organic_compounds_user`
- Password: `organic_compounds_pass`
- Database: `organic_compounds_lab3`

## Postman

Импортируй:

`postman/Organic_Compounds_Lab3.postman_collection.json`

Для POST создания услуги выбери файлы из:

- `postman/files/organic_compound.png`
- `postman/files/organic_compound.webm`

После POST коллекция сама записывает `draftId`, после PUT публикации — `compoundId`.

## Важная последовательность показа

Импортируй коллекцию, выбери файлы в запросе 02 и выполняй запросы по порядку из `docs/SCREENSHOT_ORDER.md`. В этом сценарии создаётся отдельная демонстрационная карточка, которую коллекция логически удаляет в конце. Команды `db:seed` и `db:reset` очищают таблицы ЛР3 и нужны только для загрузки исходного демонстрационного набора.
