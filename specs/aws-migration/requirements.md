This specification is to migrate from Supabase to AWS and each step should have a cloudformation template:

1) The authentication should move to using Cognito, with a user pool called 'snapit-dev' and a client for the application to use.
2) The images should be stored in an S3 bucket called snapit-user-snaps-dev
3) The SQL data should be stored in an AWS Aurora Database - this should one database with a schema called 'snapit-dev'.  
4) Persisting a snap should be done using an AWS Lambda (similar to the Supabase Edge function)
5) Deleting user a account should be done using an AWS Lambda (similar to the Supabase Edge function)
6) Any keys for the database access or the Claude API key should be stored in AWS Secrets Manager

