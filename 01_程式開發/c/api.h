#pragma once
#include <stdbool.h>
#define API(name) __attribute__((export_name(#name)))
#define HOST extern __attribute__((import_module("env")))
